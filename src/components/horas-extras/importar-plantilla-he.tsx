"use client";

import { useState, type DragEvent } from "react";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Loader2, RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSesion } from "@/lib/auth/sesion";
import { mensajeErrorCarga } from "@/lib/datos/periodo";
import { interpretarBase, planPlantilla, type ErrorFilaHE, type FilaHE, type HEGuardada, type Sobrante } from "@/lib/horas-extras/plantilla";
import { leerTarifasPlantilla, planTarifas, type CambioFicha, type Tarifa } from "@/lib/horas-extras/modelo";
import { aplicarPlantilla, cargarHorasExtras, cargarTarifas, type EliminadaHE } from "@/lib/horas-extras/servicio";
import { cargarTrabajadoresBasicos } from "@/lib/justificaciones/servicio";
import { diaCorto, formatearFecha } from "@/lib/modelo/fechas";
import { cn } from "@/lib/utils";
import { horasTxt, pesos } from "./registro-he";

type Plan = ReturnType<typeof planPlantilla>;
type Decision = "conservar" | "eliminar";
type Etapa =
  | { tipo: "inicio" }
  | { tipo: "leyendo"; archivo: string }
  | { tipo: "revision"; archivo: string; plan: Plan; errores: ErrorFilaHE[]; desde: string; hasta: string; tarifas: Tarifa[]; fichas: CambioFicha[]; avisos: string[] }
  | { tipo: "guardando"; hechas: number; total: number }
  | { tipo: "listo"; resumen: string };

const n = (x: number) => x.toLocaleString("es-CL");
const hh = (h: string | null) => (h ? h.slice(0, 5) : "");
const horasFila = (f: Pick<FilaHE, "horas50" | "horas100">) =>
  `${horasTxt(f.horas50 + f.horas100)} h · ${f.horas100 > 0 ? (f.horas50 > 0 ? "mixto" : "100%") : "50%"}`;

function ListaFilas({ filas, vacio }: { filas: FilaHE[]; vacio: string }) {
  if (!filas.length) return <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">{vacio}</p>;
  return (
    <ul className="max-h-96 divide-y overflow-auto rounded-lg border text-sm">
      {filas.slice(0, 400).map((f) => (
        <li key={`${f.rut}${f.fecha}${f.faena}${f.cultivo}`} className="flex flex-wrap gap-x-3 px-3 py-1.5">
          <span className="w-20 tabular-nums text-muted-foreground">
            {diaCorto(f.fecha)} {formatearFecha(f.fecha).slice(0, 5)}
          </span>
          <span className="min-w-0 flex-1 truncate font-medium">{f.nombre}</span>
          <span className="text-muted-foreground">{[f.faena, f.cultivo].filter(Boolean).join(" · ")}</span>
          <span className="tabular-nums">{horasFila(f)}</span>
        </li>
      ))}
    </ul>
  );
}

const aEliminada = (h: HEGuardada): EliminadaHE => ({
  id: h.id,
  origen: h.origen ?? "",
  rut: h.rut,
  nombre: h.nombre ?? h.rut,
  fecha: h.fecha,
  horas50: h.horas50,
  horas100: h.horas100,
  faena: h.faena,
  cultivo: h.cultivo,
  cargo: h.cargo,
  entrada: h.entrada ?? null,
  salida: h.salida ?? null,
});

/** Registros guardados que no vienen en el archivo, con la decisión de cada uno. */
function ListaSobrantes({
  sobrantes,
  decisionDe,
  alDecidir,
}: {
  sobrantes: Sobrante[];
  decisionDe: (s: Sobrante) => Decision | undefined;
  alDecidir: (id: string, d: Decision) => void;
}) {
  return (
    <ul className="max-h-96 divide-y overflow-auto rounded-lg border text-sm">
      {sobrantes.map((s) => {
        const h = s.registro;
        const decision = decisionDe(s);
        const boton = (d: Decision, texto: string) => (
          <Button
            size="sm"
            variant={decision !== d ? "outline" : d === "eliminar" ? "destructive" : "default"}
            aria-pressed={decision === d}
            aria-label={`${texto} las horas de ${h.nombre ?? h.rut} del ${formatearFecha(h.fecha)}`}
            onClick={() => alDecidir(h.id, d)}
          >
            {texto}
          </Button>
        );
        return (
          <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
            <div className="min-w-0 flex-1 basis-64">
              <p>
                <span className="font-medium">{h.nombre ?? h.rut}</span>{" "}
                <span className="tabular-nums text-muted-foreground">
                  {diaCorto(h.fecha)} {formatearFecha(h.fecha).slice(0, 5)}
                </span>
              </p>
              <p className="text-muted-foreground">{[h.faena, h.cultivo, horasFila(h)].filter(Boolean).join(" · ")}</p>
              {s.posibleDoble === "mismoDia" && (
                <p className="text-amber-700">El archivo trae ese mismo día con otra faena o cultivo. Si es una corrección, conservar ambos lo pagaría dos veces.</p>
              )}
              {s.posibleDoble === "otraPersona" && (
                <p className="text-amber-700">El archivo trae las mismas horas para otra persona con nombre parecido. Si es una corrección, conservar ambos lo pagaría dos veces.</p>
              )}
              {s.conError && <p className="text-amber-700">Puede ser una de las filas con error. Revísala antes de eliminar.</p>}
            </div>
            <div className="flex gap-2">
              {boton("conservar", "Conservar")}
              {boton("eliminar", "Eliminar")}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const valores = (t: Tarifa) => `50%: ${pesos(t.valor50)}, 100%: ${pesos(t.valor100)}`;

/** Compara la hoja VALOR HORA del archivo con las tarifas guardadas. Si no se puede leer, no cambia nada. */
function revisarTarifas(hoja: unknown[][] | null, trabajadores: { rut: string; nombre: string }[], guardadas: Map<string, Tarifa>) {
  const avisos: string[] = [];
  let archivo: Tarifa[] = [];
  if (!hoja) avisos.push("El archivo no trae la hoja VALOR HORA, así que las fichas no se actualizarán.");
  else
    try {
      archivo = leerTarifasPlantilla(hoja, trabajadores).tarifas;
    } catch (e) {
      console.error(e);
      avisos.push("No se pudo leer la hoja VALOR HORA, así que las fichas no se actualizarán.");
    }
  const plan = planTarifas(archivo, guardadas);
  if (plan.dudosas.length)
    avisos.push(
      `No se actualizará la ficha de ${plan.dudosas.map((t) => t.nombre).join(", ")}: en VALOR HORA hay fichas distintas para la misma persona o una ficha repetida en varias.`,
    );
  if (plan.valoresDistintos.length)
    avisos.push(
      `VALOR HORA trae otro valor para ${plan.valoresDistintos
        .map((v) => `${v.guardada.nombre} (guardado ${valores(v.guardada)}; archivo ${valores(v.archivo)})`)
        .join(", ")}. Los valores no se cambian aquí, porque también cambiarían los montos de meses anteriores. Si corresponde, impórtalos en Trabajadores → Tarifas.`,
    );
  return { ...plan, avisos };
}

export function ImportarPlantillaHE() {
  const { usuario } = useSesion();
  const [etapa, setEtapa] = useState<Etapa>({ tipo: "inicio" });
  const [error, setError] = useState<string | null>(null);
  const [pestana, setPestana] = useState("nuevas");
  const [decisiones, setDecisiones] = useState<Record<string, Decision>>({});

  // Nada se elimina sin elegirlo. Si conservar podría pagar dos veces, no hay opción por defecto.
  const decisionDe = (s: Sobrante): Decision | undefined => decisiones[s.registro.id] ?? (s.posibleDoble ? undefined : "conservar");

  async function procesar(archivo: File) {
    if (!usuario) return;
    setError(null);
    setEtapa({ tipo: "leyendo", archivo: archivo.name });
    try {
      const { leerHojas } = await import("@/lib/horas-extras/leer-hoja");
      const [celdas, hojaValores] = leerHojas(await archivo.arrayBuffer(), ["BASE", "VALOR HORA"]);
      if (!celdas) throw new Error("El archivo no tiene una hoja llamada BASE.");
      const [trabajadores, tarifas] = await Promise.all([cargarTrabajadoresBasicos(usuario), cargarTarifas()]);
      const t = revisarTarifas(hojaValores, trabajadores, tarifas);
      // Las personas se reconocen con las fichas nuevas, que se guardan junto con las horas.
      const r = interpretarBase(celdas, { trabajadores, tarifas: [...t.vigentes.values()] });
      if (!r.filas.length || !r.desde || !r.hasta) throw new Error(r.errores.length ? `Ninguna fila se pudo leer (${r.errores.length} con errores).` : "La hoja BASE no tiene registros.");
      const guardadas = await cargarHorasExtras(usuario, r.desde, r.hasta);
      const plan = planPlantilla(r.filas, guardadas, r.errores);
      setDecisiones({});
      setPestana(plan.nuevas.length ? "nuevas" : plan.actualizadas.length ? "actualizadas" : "errores");
      setEtapa({ tipo: "revision", archivo: archivo.name, plan, errores: r.errores, desde: r.desde, hasta: r.hasta, tarifas: [...t.nuevas, ...r.tarifasPropuestas], fichas: t.fichas, avisos: t.avisos });
    } catch (e) {
      console.error(e);
      setEtapa({ tipo: "inicio" });
      setError((e as { code?: string })?.code ? mensajeErrorCarga(e) : (e as Error).message || "No se pudo leer el archivo.");
    }
  }

  async function confirmar() {
    if (etapa.tipo !== "revision" || !usuario) return;
    const { plan, archivo, desde, hasta, errores, tarifas, fichas } = etapa;
    if (plan.sobrantes.some((s) => !decisionDe(s))) return;
    const eliminadas = plan.sobrantes.filter((s) => decisionDe(s) === "eliminar").map((s) => s.registro);
    const conservadas = plan.sobrantes.length - eliminadas.length;
    if (eliminadas.length) {
      const lista = eliminadas.slice(0, 10).map((h) => `• ${h.nombre ?? h.rut}, ${formatearFecha(h.fecha)}, ${horasTxt(h.horas50 + h.horas100)} h`);
      if (eliminadas.length > 10) lista.push(`… y ${n(eliminadas.length - 10)} más`);
      const texto = `¿Eliminar ${eliminadas.length === 1 ? "este registro" : `estos ${n(eliminadas.length)} registros`} de horas extras al importar? No se puede deshacer.`;
      if (!window.confirm(`${texto}\n\n${lista.join("\n")}`)) return;
    }
    const total = plan.nuevas.length + plan.actualizadas.length + eliminadas.length + plan.reemplazadas.length + tarifas.length + fichas.length;
    setEtapa({ tipo: "guardando", hechas: 0, total });
    try {
      await aplicarPlantilla(
        usuario,
        plan.nuevas.map((f) => ({ ...f, observacion: "", origen: "plantilla" as const })),
        plan.actualizadas.map((a) => ({
          id: a.id,
          cambios: { horas50: a.fila.horas50, horas100: a.fila.horas100, cargo: a.fila.cargo, entrada: a.fila.entrada, salida: a.fila.salida },
        })),
        `Importó horas extras de ${archivo} (${formatearFecha(desde)} al ${formatearFecha(hasta)}): ${plan.nuevas.length} nuevas, ${plan.actualizadas.length} actualizadas, ${plan.sinCambios} sin cambios${eliminadas.length ? `, ${eliminadas.length} eliminadas (no venían en la plantilla)` : ""}${conservadas ? `, ${conservadas} conservadas aunque no venían` : ""}${plan.reemplazadas.length ? `, ${plan.reemplazadas.length} sugerencias reemplazadas por lo anotado` : ""}${tarifas.length ? `, ${tarifas.length} tarifas nuevas` : ""}${fichas.length ? `, ${fichas.length} fichas actualizadas` : ""}${errores.length ? `, ${errores.length} filas con error` : ""}.`,
        (hechas, t) => setEtapa({ tipo: "guardando", hechas, total: t }),
        { eliminar: [...eliminadas, ...plan.reemplazadas].map(aEliminada), tarifas, fichas },
      );
      setEtapa({
        tipo: "listo",
        resumen: `${n(plan.nuevas.length)} nuevas, ${n(plan.actualizadas.length)} actualizadas, ${n(plan.sinCambios)} sin cambios${eliminadas.length ? `, ${n(eliminadas.length)} eliminadas` : ""}${conservadas ? `, ${n(conservadas)} conservadas aunque no venían` : ""}${plan.reemplazadas.length ? `, ${n(plan.reemplazadas.length)} sugerencias reemplazadas` : ""}${tarifas.length ? `, ${n(tarifas.length)} tarifas agregadas` : ""}${fichas.length ? `, ${n(fichas.length)} fichas actualizadas` : ""}${errores.length ? ` · ${n(errores.length)} filas con error no se importaron` : ""}.`,
      });
      toast.success("Horas extras importadas");
    } catch (e) {
      console.error(e);
      toast.error("La importación se interrumpió. Puedes volver a subir el archivo: no se duplicará nada.");
      setEtapa({ tipo: "inicio" });
    }
  }

  function alSoltar(e: DragEvent) {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) procesar(f);
  }

  if (etapa.tipo === "guardando")
    return (
      <div className="mx-auto max-w-md space-y-3 rounded-xl border p-6 text-center">
        <Loader2 className="mx-auto size-6 animate-spin text-primary" aria-hidden />
        <p className="font-medium">Guardando horas extras…</p>
        <Progress value={Math.round((etapa.hechas / Math.max(1, etapa.total)) * 100)} aria-label="Avance" />
      </div>
    );

  if (etapa.tipo === "listo")
    return (
      <div className="mx-auto max-w-md space-y-3 rounded-xl border p-6 text-center">
        <CheckCircle2 className="mx-auto size-8 text-emerald-600" aria-hidden />
        <p className="font-semibold">Importación completada</p>
        <p className="text-sm">{etapa.resumen}</p>
        <Button onClick={() => setEtapa({ tipo: "inicio" })}>
          <Upload /> Importar otro archivo
        </Button>
      </div>
    );

  if (etapa.tipo === "revision") {
    const { plan, errores, archivo, desde, hasta, tarifas, fichas, avisos } = etapa;
    const horas = (fs: FilaHE[]) => fs.reduce((s, f) => s + f.horas50 + f.horas100, 0);
    const tarjetas = [
      { id: "nuevas", titulo: "Nuevas", valor: plan.nuevas.length, color: "text-emerald-700 bg-emerald-50 border-emerald-200" },
      { id: "actualizadas", titulo: "Actualizadas", valor: plan.actualizadas.length, color: "text-sky-700 bg-sky-50 border-sky-200" },
      { id: "sin", titulo: "Sin cambios", valor: plan.sinCambios, color: "text-zinc-600 bg-zinc-50 border-zinc-200" },
      { id: "errores", titulo: "Con errores", valor: errores.length, color: "text-red-700 bg-red-50 border-red-200" },
    ];
    const porEliminar = plan.sobrantes.filter((s) => decisionDe(s) === "eliminar").length;
    const sinDecidir = plan.sobrantes.filter((s) => !decisionDe(s)).length;
    // Primero los que necesitan una decisión.
    const sobrantes = [...plan.sobrantes].sort((a, b) => Number(!a.posibleDoble) - Number(!b.posibleDoble));
    const cambios = plan.nuevas.length + plan.actualizadas.length + porEliminar + plan.reemplazadas.length + tarifas.length + fichas.length;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
          <div className="flex min-w-0 items-center gap-3">
            <FileSpreadsheet className="size-8 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0">
              <p className="truncate font-medium">{archivo}</p>
              <p className="text-sm text-muted-foreground">
                Hoja BASE · {formatearFecha(desde)} al {formatearFecha(hasta)} · {horasTxt(horas(plan.nuevas) + horas(plan.actualizadas.map((a) => a.fila)))} h por guardar
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setEtapa({ tipo: "inicio" })}>
            <RotateCcw /> Elegir otro archivo
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tarjetas.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={t.id === "sin"}
              onClick={() => setPestana(t.id)}
              className={cn("rounded-lg border p-3 text-left", t.color, pestana === t.id && "ring-2 ring-current/30")}
            >
              <span className="block text-2xl font-semibold tabular-nums">{n(t.valor)}</span>
              <span className="text-xs font-medium">{t.titulo}</span>
            </button>
          ))}
        </div>

        {sobrantes.length > 0 && (
          <section className="space-y-2 rounded-xl border border-amber-300 p-4">
            <h3 className="font-medium">
              {sobrantes.length === 1 ? "1 registro guardado no viene" : `${n(sobrantes.length)} registros guardados no vienen`} en este archivo
            </h3>
            <p className="text-sm text-muted-foreground">
              Se importaron antes desde una plantilla. Solo se eliminan los que marques con Eliminar; el resto se conserva. Si
              alguno podría pagarse dos veces, elige qué hacer antes de confirmar.
            </p>
            <ListaSobrantes
              sobrantes={sobrantes}
              decisionDe={decisionDe}
              alDecidir={(id, d) => setDecisiones((prev) => ({ ...prev, [id]: d }))}
            />
          </section>
        )}

        {avisos.length > 0 && (
          <Alert>
            <AlertTriangle aria-hidden />
            <AlertTitle>Revisa las tarifas</AlertTitle>
            <AlertDescription className="space-y-1">
              {avisos.map((a) => (
                <p key={a}>{a}</p>
              ))}
            </AlertDescription>
          </Alert>
        )}

        {(tarifas.length > 0 || fichas.length > 0 || plan.reemplazadas.length > 0) && (
          <Alert>
            <AlertTriangle aria-hidden />
            <AlertTitle>Además, al confirmar:</AlertTitle>
            <AlertDescription>
              <ul className="list-disc pl-4">
                {fichas.length > 0 && (
                  <li>
                    {fichas.length === 1 ? "Se actualizará 1 ficha" : `Se actualizarán ${n(fichas.length)} fichas`} según la hoja VALOR HORA, sin
                    cambiar valores ni montos:{" "}
                    {fichas.map((f) => `${f.nombre} (${f.antes || "sin ficha"} → ${f.despues})`).join(", ")}.
                  </li>
                )}
                {tarifas.length > 0 && (
                  <li>
                    Se agregarán tarifas tomadas del valor hora de la plantilla para:{" "}
                    {tarifas.map((t) => `${t.nombre} (${valores(t)})`).join(", ")}.
                  </li>
                )}
                {plan.reemplazadas.length > 0 && (
                  <li>
                    Lo anotado en la plantilla reemplazará {n(plan.reemplazadas.length)} sugerencias aprobadas de los mismos días:{" "}
                    {plan.reemplazadas.map((r) => `${r.nombre} (${formatearFecha(r.fecha).slice(0, 5)})`).join(", ")}.
                  </li>
                )}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        <Tabs value={pestana} onValueChange={(v) => setPestana(String(v))}>
          <TabsList>
            <TabsTrigger value="nuevas">Nuevas</TabsTrigger>
            <TabsTrigger value="actualizadas">Actualizadas</TabsTrigger>
            <TabsTrigger value="errores">Errores</TabsTrigger>
          </TabsList>
          <TabsContent value="nuevas">
            <ListaFilas filas={plan.nuevas} vacio="No hay horas extras nuevas en este archivo." />
          </TabsContent>
          <TabsContent value="actualizadas">
            {plan.actualizadas.length === 0 ? (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Ningún registro guardado cambia.</p>
            ) : (
              <ul className="max-h-96 divide-y overflow-auto rounded-lg border text-sm">
                {plan.actualizadas.map((a) => (
                  <li key={a.id} className="flex flex-wrap gap-x-3 px-3 py-1.5">
                    <span className="w-20 tabular-nums text-muted-foreground">{formatearFecha(a.fila.fecha).slice(0, 5)}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{a.fila.nombre}</span>
                    <span className="text-muted-foreground line-through">{horasFila(a.antes)}</span>
                    <span className="tabular-nums">→ {horasFila(a.fila)}</span>
                    {(a.fila.entrada || a.fila.salida) && <span className="text-muted-foreground">{hh(a.fila.entrada)}–{hh(a.fila.salida)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
          <TabsContent value="errores">
            {errores.length === 0 ? (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Todas las filas se leyeron bien.</p>
            ) : (
              <ul className="max-h-96 divide-y overflow-auto rounded-lg border text-sm">
                {errores.map((e) => (
                  <li key={e.fila} className="flex flex-wrap gap-x-3 px-3 py-1.5">
                    <span className="w-16 tabular-nums text-muted-foreground">fila {e.fila}</span>
                    <span className="min-w-0 flex-1 truncate">{e.nombre || "—"}</span>
                    <span className="text-destructive">{e.motivo}</span>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
        </Tabs>

        <div className="sticky bottom-0 -mx-4 flex items-center gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:justify-end sm:px-6 lg:-mx-8 lg:px-8">
          <Button variant="outline" onClick={() => setEtapa({ tipo: "inicio" })}>
            Cancelar
          </Button>
          <Button className="flex-1 sm:flex-none" onClick={confirmar} disabled={cambios === 0 || sinDecidir > 0}>
            {sinDecidir > 0 ? `Falta decidir ${n(sinDecidir)}` : `Confirmar (${n(cambios)} cambios)`}
          </Button>
        </div>
      </div>
    );
  }

  const leyendo = etapa.tipo === "leyendo";
  return (
    <div className="space-y-4">
      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={alSoltar}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center hover:bg-muted/40",
          leyendo && "pointer-events-none opacity-70",
        )}
      >
        {leyendo ? <Loader2 className="size-8 animate-spin text-primary" aria-hidden /> : <Upload className="size-8 text-primary" aria-hidden />}
        <span className="font-medium">{leyendo ? `Leyendo ${etapa.archivo}…` : "Arrastra aquí la plantilla de horas extras o haz clic para elegirla"}</span>
        <span className="text-sm text-muted-foreground">
          Se leen las horas de la hoja BASE y las fichas de VALOR HORA. Cada fila se asocia al trabajador por su ficha o por su nombre. Reimportar no duplica.
        </span>
        <input
          type="file"
          accept=".xlsx,.xls"
          className="sr-only"
          disabled={leyendo}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) procesar(f);
            e.target.value = "";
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
    </div>
  );
}
