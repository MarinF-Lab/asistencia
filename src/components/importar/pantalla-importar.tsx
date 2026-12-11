"use client";

import { useMemo, useRef, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSesion } from "@/lib/auth/sesion";
import { FormatoNoReconocido, interpretarFilas, type ResultadoInterpretacion } from "@/lib/importacion/interpretar";
import {
  armarPlan,
  cambiosTrabajadores,
  operacionesDelPlan,
  type CambioTrabajador,
  type Decision,
  type PlanImportacion,
} from "@/lib/importacion/plan";
import { formatearFecha } from "@/lib/modelo/fechas";
import { cn } from "@/lib/utils";
import { BotonCtrlit, BotonNominaCtrlit } from "./boton-ctrlit";
import { RevisionNomina, type RevisionNominaDatos } from "./revision-nomina";
import { EliminarRegistros } from "./eliminar-registros";
import { PanelDuplicados } from "./duplicados";
import { TablaActualizadas, TablaErrores, TablaNuevas } from "./tablas";

type Etapa =
  | { tipo: "inicio" }
  | { tipo: "leyendo"; archivo: string }
  | {
      tipo: "revision";
      archivo: string;
      lectura: ResultadoInterpretacion;
      plan: PlanImportacion;
      trabajadores: CambioTrabajador[];
    }
  | ({ tipo: "nomina" } & RevisionNominaDatos)
  | { tipo: "guardando"; archivo: string; hechas: number; total: number }
  | { tipo: "listo"; archivo: string; resumen: string[] };

const n = (x: number) => x.toLocaleString("es-CL");

export function PantallaImportar() {
  const { usuario, modoDemo } = useSesion();
  const [etapa, setEtapa] = useState<Etapa>({ tipo: "inicio" });
  const [error, setError] = useState<string | null>(null);
  const [decisionDefecto, setDecisionDefecto] = useState<Decision>("omitir");
  const [decisiones, setDecisiones] = useState<Record<string, Decision>>({});
  const [pestana, setPestana] = useState("nuevas");
  const [arrastrando, setArrastrando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function procesar(archivo: File) {
    setError(null);
    const { extensionValida, leerLibro, EXTENSIONES_ACEPTADAS } = await import("@/lib/importacion/leer");
    if (!extensionValida(archivo.name)) {
      setError(`Formato no admitido. Sube un archivo ${EXTENSIONES_ACEPTADAS.join(", ")}.`);
      return;
    }
    setEtapa({ tipo: "leyendo", archivo: archivo.name });
    try {
      const celdas = leerLibro(await archivo.arrayBuffer(), archivo.name);
      const nomina = await import("@/lib/importacion/trabajadores");
      if (nomina.esNominaTrabajadores(celdas)) {
        const lectura = nomina.interpretarNomina(celdas);
        if (!lectura.fichas.length) {
          setEtapa({ tipo: "inicio" });
          setError(
            lectura.errores.length
              ? `Ninguna fila de la nómina se pudo leer (${lectura.errores.length} con errores).`
              : "La nómina no trae trabajadores.",
          );
          return;
        }
        const guardados = modoDemo
          ? new Map<string, Record<string, unknown>>()
          : await (await import("@/lib/importacion/firestore")).cargarFichasGuardadas();
        const r = nomina.cambiosNomina(lectura.fichas, guardados);
        setEtapa({ tipo: "nomina", archivo: archivo.name, lectura, ...r });
        return;
      }
      const lectura = interpretarFilas(celdas);
      if (!lectura.filas.length) {
        setEtapa({ tipo: "inicio" });
        setError(
          lectura.errores.length
            ? `Ninguna fila se pudo leer (${lectura.errores.length} con errores).`
            : "El archivo no tiene marcaciones.",
        );
        return;
      }

      let guardadas: Awaited<ReturnType<typeof import("@/lib/importacion/firestore").cargarMarcacionesGuardadas>> = [];
      let trabajadoresGuardados = new Map();
      if (!modoDemo) {
        const fs = await import("@/lib/importacion/firestore");
        [guardadas, trabajadoresGuardados] = await Promise.all([
          fs.cargarMarcacionesGuardadas(lectura.desde!, lectura.hasta!),
          fs.cargarTrabajadoresGuardados(),
        ]);
      }
      const plan = armarPlan(lectura.filas, guardadas);
      const trabajadores = cambiosTrabajadores(lectura.filas, trabajadoresGuardados);
      setDecisiones({});
      setPestana(plan.duplicados.length ? "duplicados" : plan.nuevas.length ? "nuevas" : "actualizadas");
      setEtapa({ tipo: "revision", archivo: archivo.name, lectura, plan, trabajadores });
    } catch (e) {
      setEtapa({ tipo: "inicio" });
      if (e instanceof FormatoNoReconocido) setError(e.message);
      else {
        console.error(e);
        setError(
          (e as { code?: string })?.code === "permission-denied"
            ? "No tienes permiso para leer los datos guardados. Ingresa como administrador."
            : "No se pudo leer el archivo. ¿Está dañado o protegido con contraseña?",
        );
      }
    }
  }

  function alSoltar(e: DragEvent) {
    e.preventDefault();
    setArrastrando(false);
    const f = e.dataTransfer.files?.[0];
    if (f) procesar(f);
  }

  const operaciones = useMemo(
    () => (etapa.tipo === "revision" ? operacionesDelPlan(etapa.plan, decisionDefecto, decisiones) : []),
    [etapa, decisionDefecto, decisiones],
  );

  async function confirmar() {
    if (etapa.tipo !== "revision" || !usuario) return;
    const { archivo, plan, lectura, trabajadores } = etapa;
    const resumen = [
      `${n(plan.nuevas.length)} nuevas`,
      `${n(plan.actualizadas.length)} actualizadas`,
      `${n(plan.sinCambios)} sin cambios`,
      plan.duplicados.length ? `${n(plan.duplicados.length)} duplicados` : null,
      lectura.errores.length ? `${n(lectura.errores.length)} filas con error` : null,
    ].filter(Boolean) as string[];
    setEtapa({ tipo: "guardando", archivo, hechas: 0, total: 1 });
    try {
      const { escribirImportacion } = await import("@/lib/importacion/firestore");
      const r = await escribirImportacion({
        operaciones,
        trabajadores,
        archivo,
        usuario: { uid: usuario.uid, nombre: usuario.nombre },
        detalleAuditoria: `Importó ${archivo} (${formatearFecha(lectura.desde)} al ${formatearFecha(lectura.hasta)}): ${resumen.join(", ")}.`,
        datosAuditoria: {
          archivo,
          desde: lectura.desde,
          hasta: lectura.hasta,
          nuevas: plan.nuevas.length,
          actualizadas: plan.actualizadas.length,
          sinCambios: plan.sinCambios,
          duplicados: plan.duplicados.length,
          errores: lectura.errores.length,
          decisionDuplicados: decisionDefecto,
        },
        alAvanzar: (hechas, total) => setEtapa({ tipo: "guardando", archivo, hechas, total }),
      });
      const lineas = [
        `${n(r.marcacionesEscritas)} marcaciones guardadas`,
        r.marcacionesBorradas ? `${n(r.marcacionesBorradas)} marcaciones reemplazadas` : null,
        `${n(plan.sinCambios)} sin cambios`,
        r.trabajadoresCreados ? `${n(r.trabajadoresCreados)} trabajadores nuevos` : null,
        r.trabajadoresActualizados ? `${n(r.trabajadoresActualizados)} trabajadores actualizados` : null,
        lectura.errores.length ? `${n(lectura.errores.length)} filas con error no se importaron` : null,
      ].filter(Boolean) as string[];
      setEtapa({ tipo: "listo", archivo, resumen: lineas });
      toast.success("Importación completada");
    } catch (e) {
      console.error(e);
      toast.error("La importación se interrumpió. Puedes volver a subir el archivo: no se duplicará nada.");
      setEtapa({ tipo: "inicio" });
    }
  }

  async function confirmarNomina() {
    if (etapa.tipo !== "nomina" || !usuario) return;
    const { archivo, cambios, sinCambios, lectura, sinFechaIngreso } = etapa;
    const nuevos = cambios.filter((c) => c.nuevo).length;
    const actualizados = cambios.length - nuevos;
    const errores = lectura.errores.length + sinFechaIngreso.length;
    setEtapa({ tipo: "guardando", archivo, hechas: 0, total: 1 });
    try {
      const { escribirNomina } = await import("@/lib/importacion/firestore");
      await escribirNomina({
        cambios,
        usuario: { uid: usuario.uid, nombre: usuario.nombre },
        detalleAuditoria: `Importó la nómina ${archivo}: ${nuevos} trabajadores nuevos, ${actualizados} actualizados, ${sinCambios} sin cambios${errores ? `, ${errores} filas con error` : ""}.`,
        datosAuditoria: { archivo, tipo: "nomina", nuevos, actualizados, sinCambios, errores },
        alAvanzar: (hechas, total) => setEtapa({ tipo: "guardando", archivo, hechas, total }),
      });
      const lineas = [
        nuevos ? `${n(nuevos)} trabajadores nuevos` : null,
        `${n(actualizados)} trabajadores actualizados`,
        `${n(sinCambios)} sin cambios`,
        errores ? `${n(errores)} filas con error no se importaron` : null,
      ].filter(Boolean) as string[];
      setEtapa({ tipo: "listo", archivo, resumen: lineas });
      toast.success("Trabajadores actualizados");
    } catch (e) {
      console.error(e);
      toast.error("La importación se interrumpió. Puedes volver a subir el archivo: no se duplicará nada.");
      setEtapa({ tipo: "inicio" });
    }
  }

  function reiniciar() {
    setEtapa({ tipo: "inicio" });
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  // ------------------ Vistas ------------------

  if (etapa.tipo === "guardando") {
    const pct = Math.round((etapa.hechas / etapa.total) * 100);
    return (
      <div className="mx-auto max-w-md space-y-3 rounded-xl border p-6 text-center">
        <Loader2 className="mx-auto size-6 animate-spin text-primary" aria-hidden />
        <p className="font-medium">Guardando {etapa.archivo}…</p>
        <Progress value={pct} aria-label="Avance de la importación" />
        <p className="text-sm text-muted-foreground">No cierres esta página.</p>
      </div>
    );
  }

  if (etapa.tipo === "listo") {
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-xl border p-6 text-center">
        <CheckCircle2 className="mx-auto size-8 text-emerald-600" aria-hidden />
        <div>
          <p className="font-semibold">Importación completada</p>
          <p className="text-sm text-muted-foreground">{etapa.archivo}</p>
        </div>
        <ul className="space-y-1 text-sm">
          {etapa.resumen.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <Button onClick={reiniciar}>
          <Upload aria-hidden /> Importar otro archivo
        </Button>
      </div>
    );
  }

  if (etapa.tipo === "nomina") {
    return <RevisionNomina datos={etapa} modoDemo={modoDemo} onConfirmar={confirmarNomina} onCancelar={reiniciar} />;
  }

  if (etapa.tipo === "revision") {
    const { lectura, plan, trabajadores, archivo } = etapa;
    const nTrab = new Set(lectura.filas.map((f) => f.rut)).size;
    const advertencias = lectura.filas.filter((f) => f.advertencias.length);
    const nuevosTrab = trabajadores.filter((t) => t.nuevo).length;
    const hayCambios = operaciones.length > 0 || trabajadores.length > 0;
    const tarjetas = [
      { id: "nuevas", titulo: "Nuevas", valor: plan.nuevas.length, color: "text-emerald-700 bg-emerald-50 border-emerald-200" },
      { id: "actualizadas", titulo: "Actualizadas", valor: plan.actualizadas.length, color: "text-sky-700 bg-sky-50 border-sky-200" },
      { id: "sin", titulo: "Sin cambios", valor: plan.sinCambios, color: "text-zinc-600 bg-zinc-50 border-zinc-200" },
      { id: "duplicados", titulo: "Duplicadas", valor: plan.duplicados.length, color: "text-amber-800 bg-amber-50 border-amber-200" },
      { id: "errores", titulo: "Con errores", valor: lectura.errores.length, color: "text-red-700 bg-red-50 border-red-200" },
    ];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
          <div className="flex min-w-0 items-center gap-3">
            <FileSpreadsheet className="size-8 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0">
              <p className="truncate font-medium">{archivo}</p>
              <p className="text-sm text-muted-foreground">
                {formatearFecha(lectura.desde)} al {formatearFecha(lectura.hasta)} · {n(lectura.filas.length)} marcaciones ·{" "}
                {n(nTrab)} trabajadores{nuevosTrab ? ` (${n(nuevosTrab)} nuevos)` : ""}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={reiniciar}>
            <RotateCcw aria-hidden /> Elegir otro archivo
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {tarjetas.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={t.id === "sin"}
              onClick={() => setPestana(t.id)}
              className={cn(
                "rounded-lg border p-3 text-left transition-shadow enabled:hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                t.color,
                pestana === t.id && "ring-2 ring-current/30",
              )}
            >
              <span className="block text-2xl font-semibold tabular-nums">{n(t.valor)}</span>
              <span className="text-xs font-medium">{t.titulo}</span>
            </button>
          ))}
        </div>

        {modoDemo && (
          <Alert>
            <AlertTriangle aria-hidden />
            <AlertTitle>Modo demostración</AlertTitle>
            <AlertDescription>
              Puedes revisar el archivo, pero no se guarda nada hasta conectar tu usuario administrador.
            </AlertDescription>
          </Alert>
        )}

        {!modoDemo && !hayCambios && (
          <Alert>
            <CheckCircle2 aria-hidden />
            <AlertTitle>Todo ya estaba guardado</AlertTitle>
            <AlertDescription>Este archivo no trae marcaciones nuevas ni cambios.</AlertDescription>
          </Alert>
        )}

        {advertencias.length > 0 && (
          <Alert>
            <AlertTriangle aria-hidden />
            <AlertTitle>{n(advertencias.length)} filas con advertencias (se importarán igual)</AlertTitle>
            <AlertDescription>
              {[...new Set(advertencias.flatMap((f) => f.advertencias))].join(". ")}.
            </AlertDescription>
          </Alert>
        )}

        <Tabs value={pestana} onValueChange={(v) => setPestana(String(v))}>
          <div className="overflow-x-auto">
            <TabsList>
              <TabsTrigger value="nuevas">Nuevas</TabsTrigger>
              <TabsTrigger value="actualizadas">Actualizadas</TabsTrigger>
              <TabsTrigger value="duplicados">Duplicadas</TabsTrigger>
              <TabsTrigger value="errores">Errores</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="nuevas">
            <TablaNuevas filas={plan.nuevas} />
          </TabsContent>
          <TabsContent value="actualizadas">
            <TablaActualizadas items={plan.actualizadas} />
          </TabsContent>
          <TabsContent value="duplicados">
            <PanelDuplicados
              grupos={plan.duplicados}
              decisionDefecto={decisionDefecto}
              onDecisionDefecto={(d) => {
                setDecisionDefecto(d);
                setDecisiones({});
              }}
              decisiones={decisiones}
              onDecision={(clave, d) => setDecisiones((x) => ({ ...x, [clave]: d }))}
            />
          </TabsContent>
          <TabsContent value="errores">
            <TablaErrores errores={lectura.errores} />
          </TabsContent>
        </Tabs>

        <div className="sticky bottom-0 -mx-4 flex items-center gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:justify-end sm:gap-3 sm:px-6 lg:-mx-8 lg:px-8">
          <Button variant="outline" onClick={reiniciar}>
            Cancelar
          </Button>
          <Button className="flex-1 sm:flex-none" onClick={confirmar} disabled={modoDemo || !hayCambios}>
            Confirmar ({n(operaciones.length)} cambios)
          </Button>
        </div>
      </div>
    );
  }

  // inicio / leyendo
  const leyendo = etapa.tipo === "leyendo";
  return (
    <div className="space-y-4">
      <BotonCtrlit />
      <BotonNominaCtrlit />
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setArrastrando(true);
        }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={alSoltar}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors",
          "focus-within:ring-2 focus-within:ring-ring",
          arrastrando ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40",
          leyendo && "pointer-events-none opacity-70",
        )}
      >
        {leyendo ? (
          <Loader2 className="size-8 animate-spin text-primary" aria-hidden />
        ) : (
          <Upload className="size-8 text-primary" aria-hidden />
        )}
        <span className="font-medium">
          {leyendo ? `Leyendo ${etapa.archivo}…` : "Arrastra aquí el archivo o haz clic para elegirlo"}
        </span>
        <span className="text-sm text-muted-foreground">
          Archivo de asistencia o nómina de trabajadores de ctrlit (.xls, .xlsx o .csv). Se reconoce
          solo; lo que ya está guardado no se duplica.
        </span>
        <input
          ref={inputRef}
          type="file"
          accept=".xls,.xlsx,.csv"
          className="sr-only"
          disabled={leyendo}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) procesar(f);
          }}
        />
      </label>
      {error && (
        <Alert variant="destructive">
          <AlertTriangle aria-hidden />
          <AlertTitle>No se pudo importar</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!modoDemo && <EliminarRegistros />}
    </div>
  );
}
