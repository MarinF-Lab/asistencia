"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, Loader2, Search } from "lucide-react";
import { BotonesExportar, marcaGenerado } from "@/components/comunes/botones-exportar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSesion } from "@/lib/auth/sesion";
import { mensajeErrorCarga } from "@/lib/datos/periodo";
import { textoCelda, type TablaExportable } from "@/lib/exportar/tablas";
import { tablaHEPorDia, tablaHEPorTrabajador } from "@/lib/exportar/tablas-he";
import { filtrarRegistros, resumirPorTrabajador, totalizar, type Tarifas } from "@/lib/horas-extras/reportes";
import { cargarHorasExtras, cargarTarifas, type HoraExtraListado } from "@/lib/horas-extras/servicio";
import { hoyISO } from "@/lib/modelo/fechas";
import { cn } from "@/lib/utils";
import { horasTxt, limitesMes, moverMes, nombreMes, pesos } from "./registro-he";

const TIPOS = { trabajador: "Por trabajador", dia: "Por día" } as const;
type Tipo = keyof typeof TIPOS;

function Tarjeta({ titulo, valor, nota }: { titulo: string; valor: string; nota?: string }) {
  return (
    <div className="rounded-xl border p-3">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p className="text-2xl font-semibold tabular-nums">{valor}</p>
      {nota && <p className="text-xs text-amber-700">{nota}</p>}
    </div>
  );
}

/** Muestra la misma tabla que se exporta. La columna del nombre queda fija al desplazarse. */
function TablaReporte({ tabla }: { tabla: TablaExportable }) {
  const nombre = (tabla.columnasFijas ?? 1) - 1;
  const numericas = new Set(tabla.numericas);
  const subtotales = new Set(tabla.subtotales);
  const celda = (i: number) =>
    cn("px-2.5 py-1.5 whitespace-nowrap", numericas.has(i) ? "text-right tabular-nums" : "text-left", i === nombre && "sticky left-0 z-10");
  return (
    <div className="max-h-[70vh] overflow-auto rounded-xl border" tabIndex={0} role="region" aria-label={tabla.titulo}>
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead className="sticky top-0 z-20">
          {[tabla.encabezado, ...(tabla.encabezado2 ? [tabla.encabezado2] : [])].map((linea, k) => (
            <tr key={k}>
              {linea.map((h, i) => (
                <th key={i} scope="col" className={cn(celda(i), "bg-muted font-medium", k > 0 && "pt-0 text-xs font-normal text-muted-foreground")}>
                  {h}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {tabla.filas.map((fila, f) => (
            <tr key={f}>
              {fila.map((c, i) => (
                <td key={i} className={cn(celda(i), "border-t", subtotales.has(f) ? "bg-muted font-semibold" : "bg-background")}>
                  {textoCelda(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Reportes por trabajador y por día. Los supervisores ven su equipo, sin fichas, valores ni montos. */
export function ReportesHE() {
  const { usuario } = useSesion();
  const [{ desde, hasta }, setPeriodo] = useState(() => limitesMes(hoyISO().slice(0, 7)));
  const [tipo, setTipo] = useState<Tipo>("trabajador");
  const [busqueda, setBusqueda] = useState("");
  const [carga, setCarga] = useState<{ clave: string; registros: HoraExtraListado[]; tarifas: Tarifas } | null>(null);
  const [fallo, setFallo] = useState<{ clave: string; mensaje: string } | null>(null);
  const valido = !!desde && !!hasta && desde <= hasta;
  const clave = `${desde}|${hasta}`;

  useEffect(() => {
    if (!usuario || !valido) return;
    let vigente = true;
    // Los supervisores no cargan tarifas (las reglas tampoco se lo permiten).
    Promise.all([cargarHorasExtras(usuario, desde, hasta), usuario.rol === "supervisor" ? null : cargarTarifas()])
      .then(([registros, tarifas]) => vigente && setCarga({ clave, registros, tarifas }))
      .catch((e) => {
        console.error(e);
        if (vigente) setFallo({ clave, mensaje: mensajeErrorCarga(e) });
      });
    return () => {
      vigente = false;
    };
  }, [usuario, desde, hasta, valido, clave]);

  const datos = valido && carga?.clave === clave ? carga : null;
  const error = valido && !datos && fallo?.clave === clave ? fallo.mensaje : null;

  const vista = useMemo(() => {
    if (!datos) return null;
    const registros = filtrarRegistros(datos.registros, busqueda);
    const armar = (generado: string) =>
      (tipo === "trabajador" ? tablaHEPorTrabajador : tablaHEPorDia)({ registros, tarifas: datos.tarifas, desde, hasta, busqueda, generado });
    const resumen = resumirPorTrabajador(registros, datos.tarifas);
    return {
      armar,
      tabla: armar(""),
      personas: resumen.length,
      totales: totalizar(resumen),
      sinTarifa: datos.tarifas ? resumen.filter((r) => !r.tarifa).length : 0,
    };
  }, [datos, busqueda, tipo, desde, hasta]);

  if (!usuario) return null;
  const mes = (desde || hoyISO()).slice(0, 7);
  const limites = limitesMes(mes);
  const esMes = desde === limites.desde && hasta === limites.hasta;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Mes anterior" onClick={() => setPeriodo(limitesMes(moverMes(mes, -1)))}>
            <ChevronLeft />
          </Button>
          <span className="min-w-36 text-center font-medium first-letter:uppercase">{esMes ? nombreMes(mes) : "Fechas elegidas"}</span>
          <Button variant="outline" size="icon" aria-label="Mes siguiente" onClick={() => setPeriodo(limitesMes(moverMes(mes, 1)))}>
            <ChevronRight />
          </Button>
        </div>
        <label className="space-y-1">
          <span className="block text-xs text-muted-foreground">Desde</span>
          <Input type="date" className="w-40" value={desde} onChange={(e) => setPeriodo({ desde: e.target.value, hasta })} />
        </label>
        <label className="space-y-1">
          <span className="block text-xs text-muted-foreground">Hasta</span>
          <Input type="date" className="w-40" value={hasta} onChange={(e) => setPeriodo({ desde, hasta: e.target.value })} />
        </label>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Buscar" placeholder="Buscar trabajador, fundo, faena…" className="pl-8" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border p-0.5" role="group" aria-label="Tipo de reporte">
          {(Object.keys(TIPOS) as Tipo[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTipo(t)}
              aria-pressed={tipo === t}
              className={cn("rounded-md px-3 py-1 text-sm", tipo === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
            >
              {TIPOS[t]}
            </button>
          ))}
        </div>
        {vista && (
          <BotonesExportar
            armar={() => vista.armar(marcaGenerado(usuario.nombre))}
            modoPdf={tipo === "trabajador" ? "lista" : "dias"}
            deshabilitado={vista.personas === 0}
          />
        )}
      </div>

      {!valido && <p className="text-sm text-amber-700">Elige una fecha “Desde” que no sea posterior a “Hasta”.</p>}
      {error && (
        <Alert variant="destructive">
          <AlertTitle>No se pudo cargar el reporte</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {valido && !datos && !error && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />}

      {vista && vista.personas === 0 && (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-12 text-center">
          <Clock className="size-8 text-muted-foreground" aria-hidden />
          <p className="mt-3 font-medium">Sin horas extras en este período</p>
          <p className="mt-1 text-sm text-muted-foreground">Cambia las fechas o la búsqueda.</p>
        </div>
      )}

      {vista && vista.personas > 0 && datos && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Tarjeta titulo="Trabajadores" valor={String(vista.personas)} />
            <Tarjeta titulo="Horas al 50%" valor={horasTxt(vista.totales.horas50)} />
            <Tarjeta titulo="Horas al 100%" valor={horasTxt(vista.totales.horas100)} />
            {datos.tarifas && (
              <Tarjeta
                titulo="Total a pagar"
                valor={pesos(vista.totales.monto)}
                nota={vista.sinTarifa ? `Sin contar a ${vista.sinTarifa} ${vista.sinTarifa === 1 ? "persona" : "personas"} sin tarifa` : undefined}
              />
            )}
          </div>
          <TablaReporte tabla={vista.tabla} />
        </>
      )}
    </div>
  );
}
