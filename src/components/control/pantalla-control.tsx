"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Columns3, Loader2, Maximize2, Minimize2, Search } from "lucide-react";
import { toast } from "sonner";
import { BotonesExportar, exportarArchivo, marcaGenerado } from "@/components/comunes/botones-exportar";
import { FiltroIngreso, type RangoIngreso } from "@/components/comunes/filtro-ingreso";
import { SelectorMultiple } from "@/components/comunes/selector-multiple";
import { DetalleDia } from "@/components/control/detalle-dia";
import { DialogoPdf } from "@/components/control/dialogo-pdf";
import { tablaControl } from "@/lib/exportar/tablas";
import { Leyenda, VISUAL_ESTADO } from "@/components/estados/estado-visual";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useSesion } from "@/lib/auth/sesion";
import { describirFiltrosControl, filtrarControl, opcionesFiltros, type FiltrosControl } from "@/lib/control/filtros";
import { cargarPeriodo, mensajeErrorCarga, type DatosPeriodo } from "@/lib/datos/periodo";
import {
  calcularPeriodo,
  ESTADOS_TOTALES,
  formatearHoras,
  type DiaTrabajador,
  type TrabajadorEstado,
} from "@/lib/estados/estados";
import { diaCorto, esFinDeSemana, formatearFecha, hoyISO, rangoFechas, sumarDias } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import { cn } from "@/lib/utils";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const CODIGO_TOTAL: Record<(typeof ESTADOS_TOTALES)[number], string> = {
  Presente: "P",
  "Falta entrada": "FE",
  "Falta salida": "FS",
  Ausente: "A",
  Justificado: "J",
};

const CLAVE_AREA_SUP = "asistencia.control.areaSupervisor";
const CLAVE_PERSONAL = "asistencia.control.personal";

/** Listado de personal elegido en Control (se recuerda en este navegador). */
function leerPersonal(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_PERSONAL) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function limitesMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  const desde = `${mes}-01`;
  const siguiente = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
  return { desde, hasta: sumarDias(siguiente, -1) };
}
function moverMes(mes: string, delta: number) {
  const [a, m] = mes.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1 + delta, 1));
  return `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function PantallaControl() {
  const { usuario } = useSesion();
  const hoy = hoyISO();
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const [datos, setDatos] = useState<{ mes: string; valor: DatosPeriodo } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [seleccion, setSeleccion] = useState<{ trabajador: TrabajadorEstado; dia: DiaTrabajador } | null>(null);
  const { desde, hasta } = limitesMes(mes);

  const [pdfAbierto, setPdfAbierto] = useState(false);
  const [personal, setPersonal] = useState<string[]>(leerPersonal);
  const [ingreso, setIngreso] = useState<RangoIngreso>({ desde: "", hasta: "" });
  const [supervisores, setSupervisores] = useState<string[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [soloProblemas, setSoloProblemas] = useState(false);
  function cambiarPersonal(ruts: string[]) {
    setPersonal(ruts);
    try {
      localStorage.setItem(CLAVE_PERSONAL, JSON.stringify(ruts));
    } catch {
      /* sin almacenamiento: solo dura esta visita */
    }
  }

  // Pantalla completa: la tabla ocupa toda la ventana (se sale con Esc o con "Salir").
  const [ampliado, setAmpliado] = useState(false);
  useEffect(() => {
    if (!ampliado) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !seleccion) setAmpliado(false);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", alTeclear);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", alTeclear);
    };
  }, [ampliado, seleccion]);

  // Mostrar u ocultar las columnas Área y Supervisor (se recuerda en este navegador).
  const [mostrarAreaSup, setMostrarAreaSup] = useState(() => {
    try {
      return localStorage.getItem(CLAVE_AREA_SUP) !== "no";
    } catch {
      return true;
    }
  });
  function cambiarAreaSup(valor: boolean) {
    setMostrarAreaSup(valor);
    try {
      localStorage.setItem(CLAVE_AREA_SUP, valor ? "si" : "no");
    } catch {
      /* sin almacenamiento: solo dura esta visita */
    }
  }

  useEffect(() => {
    if (!usuario) return;
    let vigente = true;
    cargarPeriodo(usuario, desde, hasta)
      .then((valor) => {
        if (!vigente) return;
        setDatos({ mes, valor });
        setError(null);
      })
      .catch((e) => {
        console.error(e);
        if (vigente) setError(mensajeErrorCarga(e));
      });
    return () => {
      vigente = false;
    };
  }, [usuario, mes, desde, hasta]);

  function cambiarMes(delta: number) {
    setError(null);
    setMes(moverMes(mes, delta));
  }

  const cargando = !error && datos?.mes !== mes;
  const fechas = useMemo(() => rangoFechas(desde, hasta), [desde, hasta]);

  const filas = useMemo(() => {
    if (!datos || datos.mes !== mes) return [];
    return calcularPeriodo({ desde, hasta, hoy, ...datos.valor });
  }, [datos, mes, desde, hasta, hoy]);

  const opcionesPersonal = useMemo(
    () =>
      [...filas]
        .map((f) => f.trabajador)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
        .map((t) => ({ valor: t.rut, etiqueta: t.nombre, detalle: `${formatearRut(t.rut)} · ${t.supervisor}` })),
    [filas],
  );
  const opciones = useMemo(() => opcionesFiltros(filas.map((f) => f.trabajador)), [filas]);
  const aOpciones = (xs: string[]) => xs.map((x) => ({ valor: x, etiqueta: x }));
  // Solo cuentan los elegidos que tienen datos este mes (la lista se recuerda entre meses).
  const personalDelMes = useMemo(() => {
    const presentes = new Set(filas.map((f) => f.trabajador.rut));
    return personal.filter((r) => presentes.has(r));
  }, [filas, personal]);

  const filtros: FiltrosControl = useMemo(
    () => ({
      busqueda,
      ruts: personal,
      supervisores,
      areas,
      ingresoDesde: ingreso.desde,
      ingresoHasta: ingreso.hasta,
      soloProblemas,
    }),
    [busqueda, personal, supervisores, areas, ingreso, soloProblemas],
  );
  const visibles = useMemo(() => filtrarControl(filas, filtros), [filas, filtros]);
  const filtrosTexto = describirFiltrosControl(filtros, visibles.length);
  // Con el filtro de ingreso activo, se marca en la grilla el día exacto de ingreso de cada uno.
  const marcarIngreso = !!(ingreso.desde || ingreso.hasta);


  const feriados = datos?.valor.feriados ?? new Map<string, string>();
  const [anio, numMes] = mes.split("-").map(Number);

  const colExtra = mostrarAreaSup ? "hidden md:table-cell" : "hidden";

  return (
    <div
      className={cn(
        ampliado ? "fixed inset-0 z-40 flex flex-col gap-2 bg-background p-3 sm:p-4" : "space-y-4",
      )}
      role={ampliado ? "dialog" : undefined}
      aria-label={ampliado ? "Control a pantalla completa" : undefined}
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Mes anterior" onClick={() => cambiarMes(-1)}>
            <ChevronLeft />
          </Button>
          <span className="min-w-36 text-center font-medium capitalize">
            {MESES[numMes - 1]} {anio}
          </span>
          <Button variant="outline" size="icon" aria-label="Mes siguiente" onClick={() => cambiarMes(1)}>
            <ChevronRight />
          </Button>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Buscar trabajador"
            placeholder="Buscar por nombre o RUT"
            className="pl-8"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        <SelectorMultiple
          etiqueta="Personal"
          ocultarEtiqueta
          className="w-full sm:w-56"
          opciones={opcionesPersonal}
          seleccion={personal}
          onChange={cambiarPersonal}
        />
        {usuario?.rol !== "supervisor" && (
          <SelectorMultiple
            etiqueta="Supervisor"
            ocultarEtiqueta
            className="w-full sm:w-56"
            opciones={aOpciones(opciones.supervisores)}
            seleccion={supervisores}
            onChange={setSupervisores}
          />
        )}
        <SelectorMultiple
          etiqueta="Área"
          ocultarEtiqueta
          buscable={false}
          className="w-full sm:w-44"
          opciones={aOpciones(opciones.areas)}
          seleccion={areas}
          onChange={setAreas}
        />
        <FiltroIngreso valor={ingreso} onChange={setIngreso} />
        <label
          className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-sm"
          title="Oculta a quienes tienen todo el mes correcto y deja solo a quienes les falta marcar entrada o salida, o están ausentes"
        >
          <Checkbox checked={soloProblemas} onCheckedChange={(v) => setSoloProblemas(v === true)} />
          Solo con problemas
        </label>
        {cargando && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Cargando" />}
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <Button
            variant="outline"
            size="sm"
            className="hidden md:inline-flex"
            aria-pressed={mostrarAreaSup}
            onClick={() => cambiarAreaSup(!mostrarAreaSup)}
            title={mostrarAreaSup ? "Ocultar las columnas Área y Supervisor" : "Mostrar las columnas Área y Supervisor"}
          >
            <Columns3 /> {mostrarAreaSup ? "Ocultar área y supervisor" : "Mostrar área y supervisor"}
          </Button>
          <Button
            variant={ampliado ? "default" : "outline"}
            size="sm"
            onClick={() => setAmpliado(!ampliado)}
            title={ampliado ? "Salir de pantalla completa (Esc)" : "Ver la tabla a pantalla completa"}
          >
            {ampliado ? <Minimize2 /> : <Maximize2 />} {ampliado ? "Salir" : "Ampliar"}
          </Button>
          <BotonesExportar
            modoPdf="matriz"
            deshabilitado={visibles.length === 0}
            alPdf={() => setPdfAbierto(true)}
            armar={() =>
              tablaControl({
                filas: visibles,
                fechas,
                mesTexto: `${MESES[numMes - 1]} ${anio}`,
                busqueda: busqueda.trim(),
                filtrosTexto,
                generado: marcaGenerado(usuario?.nombre ?? ""),
              })
            }
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Leyenda />
        {marcarIngreso && (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="inline-block size-3.5 rounded ring-2 ring-violet-600 ring-offset-1" aria-hidden />
            Día de ingreso
          </span>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>No se pudo cargar el control</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!error && !cargando && filas.length > 0 && visibles.length === 0 && (
        <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
          Ningún trabajador cumple los filtros.
          {personal.length > 0 && personalDelMes.length === 0 && " Las personas seleccionadas no tienen datos en este mes."}
        </p>
      )}

      {!error && !cargando && filas.length === 0 && (
        <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
          No hay trabajadores con datos en este mes. Importa un archivo del control de acceso.
        </p>
      )}

      {visibles.length > 0 && (
        <div
          className={cn(
            "overflow-auto rounded-lg border",
            ampliado ? "min-h-0 flex-1" : "max-h-[calc(100dvh-13rem)]",
          )}
        >
          <table className="border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                <th className="sticky top-0 left-0 z-30 h-11 w-40 min-w-40 border-r border-b bg-muted px-2 text-left font-medium md:w-52 md:min-w-52">
                  Trabajador
                </th>
                <th className={cn("sticky top-0 z-20 w-28 min-w-28 border-r border-b bg-muted px-2 text-left font-medium md:left-52", colExtra)}>
                  Área
                </th>
                <th className={cn("sticky top-0 z-20 w-44 min-w-44 border-r border-b bg-muted px-2 text-left font-medium md:left-80", colExtra)}>
                  Supervisor
                </th>
                {fechas.map((f) => {
                  const libre = esFinDeSemana(f) || feriados.has(f);
                  return (
                    <th
                      key={f}
                      title={feriados.get(f)}
                      className={cn(
                        "sticky top-0 z-10 w-9 min-w-9 border-b bg-muted px-0 text-center font-medium leading-tight",
                        libre && "text-muted-foreground",
                        f === hoy && "bg-primary text-primary-foreground",
                      )}
                    >
                      <span className="block text-[10px] font-normal">{diaCorto(f)}</span>
                      {f.slice(8)}
                    </th>
                  );
                })}
                {ESTADOS_TOTALES.map((e) => (
                  <th
                    key={e}
                    title={e}
                    className="sticky top-0 z-10 w-9 min-w-9 border-b border-l bg-muted px-1 text-center font-semibold"
                  >
                    {CODIGO_TOTAL[e]}
                  </th>
                ))}
                <th className="sticky top-0 z-10 w-14 min-w-14 border-b bg-muted px-1 text-center font-semibold" title="Horas trabajadas">
                  Horas
                </th>
              </tr>
            </thead>
            <tbody>
              {visibles.map(({ trabajador: t, dias, totales, minutosTotales }) => (
                <tr key={t.rut} className="group">
                  <td className="sticky left-0 z-10 h-9 w-40 min-w-40 max-w-40 truncate border-r border-b bg-background px-2 font-medium group-hover:bg-muted md:w-52 md:min-w-52 md:max-w-52">
                    <Link
                      href={`/trabajadores/${encodeURIComponent(t.rut)}`}
                      title={`${t.nombre} · Ver ficha`}
                      className="block truncate rounded hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {t.nombre}
                    </Link>
                  </td>
                  <td className={cn("sticky z-10 max-w-28 truncate border-r border-b bg-background px-2 text-muted-foreground group-hover:bg-muted md:left-52", colExtra)} title={t.area}>
                    {t.area}
                  </td>
                  <td className={cn("sticky z-10 max-w-44 truncate border-r border-b bg-background px-2 text-muted-foreground group-hover:bg-muted md:left-80", colExtra)} title={t.supervisor}>
                    {t.supervisor}
                  </td>
                  {dias.map((d) => {
                    const esIngreso = marcarIngreso && d.fecha === t.fechaIngreso;
                    const estado = d.estado ? `${d.estado}${d.justificacion ? ` (${d.justificacion.tipo})` : ""}` : "Sin estado";
                    return (
                      <td key={d.fecha} className={cn("border-b p-0.5", d.fecha === hoy && "bg-primary/5")}>
                        <button
                          type="button"
                          onClick={() => setSeleccion({ trabajador: t, dia: d })}
                          title={esIngreso ? `Ingreso: ${formatearFecha(d.fecha)} · ${estado}` : estado}
                          aria-label={`${t.nombre}, ${d.fecha}: ${d.estado ?? "sin estado"}${esIngreso ? ", día de ingreso" : ""}`}
                          className={cn(
                            "flex h-7 w-8 items-center justify-center rounded text-[10px] font-semibold transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                            d.estado ? VISUAL_ESTADO[d.estado].celda : "text-muted-foreground/50",
                            esIngreso && "ring-2 ring-violet-600 ring-offset-1",
                          )}
                        >
                          {d.estado ? VISUAL_ESTADO[d.estado].codigo : esIngreso ? "I" : "·"}
                        </button>
                      </td>
                    );
                  })}
                  {ESTADOS_TOTALES.map((e) => (
                    <td key={e} className="border-b border-l text-center tabular-nums">
                      {totales[e] || <span className="text-muted-foreground/50">0</span>}
                    </td>
                  ))}
                  <td className="border-b px-1 text-center tabular-nums">{formatearHoras(minutosTotales)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {usuario && <DetalleDia seleccion={seleccion} rol={usuario.rol} onCerrar={() => setSeleccion(null)} />}

      {pdfAbierto && (
        <DialogoPdf
          abierto
          onCerrar={() => setPdfAbierto(false)}
          fechas={fechas}
          hoy={hoy}
          mesTexto={`${MESES[numMes - 1]} ${anio}`}
          areaSupervisorInicial={mostrarAreaSup}
          onGenerar={async (opciones) => {
            try {
              await exportarArchivo(
                "pdf",
                tablaControl({
                  filas: visibles,
                  fechas,
                  mesTexto: `${MESES[numMes - 1]} ${anio}`,
                  busqueda: busqueda.trim(),
                  filtrosTexto,
                  generado: marcaGenerado(usuario?.nombre ?? ""),
                  ...opciones,
                }),
                "matriz",
                usuario,
              );
            } catch (e) {
              console.error(e);
              toast.error("No se pudo generar el PDF.");
            }
          }}
        />
      )}
    </div>
  );
}
