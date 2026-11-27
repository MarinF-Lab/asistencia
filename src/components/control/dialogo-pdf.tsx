"use client";

import { useMemo, useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { semanasDelMes, type OpcionesControl } from "@/lib/exportar/tablas";
import { diaCorto, formatearFecha } from "@/lib/modelo/fechas";
import type { FechaISO } from "@/lib/modelo/tipos";
import { cn } from "@/lib/utils";

type Periodo = "mes" | "semana" | "fechas";

const etiquetaSemana = (s: { desde: string; hasta: string }) =>
  s.desde === s.hasta
    ? `${diaCorto(s.desde)} ${formatearFecha(s.desde).slice(0, 5)}`
    : `${diaCorto(s.desde)} ${formatearFecha(s.desde).slice(0, 5)} – ${diaCorto(s.hasta)} ${formatearFecha(s.hasta).slice(0, 5)}`;

/** Ventana para configurar el PDF de Control: período y columnas. */
export function DialogoPdf({
  abierto,
  onCerrar,
  fechas,
  hoy,
  mesTexto,
  areaSupervisorInicial,
  onGenerar,
}: {
  abierto: boolean;
  onCerrar: () => void;
  fechas: FechaISO[];
  hoy: FechaISO;
  mesTexto: string;
  areaSupervisorInicial: boolean;
  onGenerar: (opciones: OpcionesControl) => Promise<void>;
}) {
  const primera = fechas[0];
  const ultima = fechas[fechas.length - 1];
  const semanas = useMemo(() => semanasDelMes(fechas), [fechas]);
  // Por defecto, la semana de hoy si es de este mes; si no, la primera semana completa.
  const semanaInicial = Math.max(
    0,
    semanas.findIndex((s) => hoy >= s.desde && hoy <= s.hasta) >= 0
      ? semanas.findIndex((s) => hoy >= s.desde && hoy <= s.hasta)
      : semanas.findIndex((s) => s.desde !== s.hasta),
  );

  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [semana, setSemana] = useState(semanaInicial);
  const [desde, setDesde] = useState(hoy >= primera && hoy <= ultima ? hoy : primera);
  const [hasta, setHasta] = useState(hoy >= primera && hoy <= ultima ? hoy : primera);
  const [mostrarRut, setMostrarRut] = useState(true);
  const [mostrarAreaSup, setMostrarAreaSup] = useState(areaSupervisorInicial);
  const [generando, setGenerando] = useState(false);

  const rango =
    periodo === "mes"
      ? { desde: primera, hasta: ultima }
      : periodo === "semana"
        ? semanas[semana]
        : { desde, hasta: hasta < desde ? desde : hasta };
  const nDias = fechas.filter((f) => f >= rango.desde && f <= rango.hasta).length;
  const valido = periodo !== "fechas" || (desde >= primera && hasta <= ultima && desde <= hasta);

  async function generar() {
    setGenerando(true);
    try {
      await onGenerar({ ...rango, mostrarRut, mostrarAreaSupervisor: mostrarAreaSup });
      onCerrar();
    } finally {
      setGenerando(false);
    }
  }

  const opcionPeriodo = (valor: Periodo, titulo: string) => (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
        periodo === valor ? "border-primary bg-primary/5 font-medium" : "hover:bg-muted",
      )}
    >
      <input
        type="radio"
        name="periodo-pdf"
        className="size-4 accent-[var(--primary)]"
        checked={periodo === valor}
        onChange={() => setPeriodo(valor)}
      />
      {titulo}
    </label>
  );

  return (
    <Dialog open={abierto} onOpenChange={(o) => !o && !generando && onCerrar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Exportar a PDF</DialogTitle>
          <DialogDescription>Control de asistencia — {mesTexto}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Período</legend>
            <div className="grid grid-cols-3 gap-2">
              {opcionPeriodo("mes", "Mes completo")}
              {opcionPeriodo("semana", "Una semana")}
              {opcionPeriodo("fechas", "Fechas")}
            </div>
            {periodo === "semana" && (
              <select
                aria-label="Semana"
                value={semana}
                onChange={(e) => setSemana(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {semanas.map((s, i) => (
                  <option key={s.desde} value={i}>
                    {etiquetaSemana(s)}
                  </option>
                ))}
              </select>
            )}
            {periodo === "fechas" && (
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="block text-xs text-muted-foreground">Desde</span>
                  <Input type="date" min={primera} max={ultima} value={desde} onChange={(e) => e.target.value && setDesde(e.target.value)} />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs text-muted-foreground">Hasta</span>
                  <Input type="date" min={desde} max={ultima} value={hasta} onChange={(e) => e.target.value && setHasta(e.target.value)} />
                </label>
                <p className="col-span-2 text-xs text-muted-foreground">
                  Para un solo día, pon la misma fecha en Desde y Hasta. Solo días de {mesTexto}.
                </p>
              </div>
            )}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Columnas</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={mostrarRut} onChange={(e) => setMostrarRut(e.target.checked)} />
              Mostrar RUT
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-[var(--primary)]"
                checked={mostrarAreaSup}
                onChange={(e) => setMostrarAreaSup(e.target.checked)}
              />
              Mostrar Área y Supervisor
            </label>
          </fieldset>

          <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            {nDias} {nDias === 1 ? "día" : "días"} ({formatearFecha(rango.desde)} al {formatearFecha(rango.hasta)}). La letra se
            agranda sola: mientras menos días y columnas, más grande. Los totales se calculan solo para este período.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onCerrar} disabled={generando}>
            Cancelar
          </Button>
          <Button onClick={generar} disabled={!valido || generando}>
            {generando ? <Loader2 className="animate-spin" /> : <FileDown />} Generar PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
