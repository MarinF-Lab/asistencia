"use client";

import { DESCRIPCION_DECISION, type Decision, type GrupoDuplicado } from "@/lib/importacion/plan";
import { formatearFecha } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import { cn } from "@/lib/utils";
import { hhmm, salida, Vacio } from "./tablas";

const OPCIONES: { valor: Decision; etiqueta: string }[] = [
  { valor: "omitir", etiqueta: "Omitir" },
  { valor: "reemplazar", etiqueta: "Reemplazar" },
  { valor: "conservar", etiqueta: "Conservar ambos" },
];

function SelectorDecision({
  valor,
  onChange,
  etiqueta,
  className,
}: {
  valor: Decision;
  onChange: (d: Decision) => void;
  etiqueta: string;
  className?: string;
}) {
  return (
    <select
      aria-label={etiqueta}
      value={valor}
      onChange={(e) => onChange(e.target.value as Decision)}
      className={cn(
        "h-9 rounded-lg border border-input bg-background px-2.5 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      {OPCIONES.map((o) => (
        <option key={o.valor} value={o.valor}>
          {o.etiqueta}
        </option>
      ))}
    </select>
  );
}

export function PanelDuplicados({
  grupos,
  decisionDefecto,
  onDecisionDefecto,
  decisiones,
  onDecision,
}: {
  grupos: GrupoDuplicado[];
  decisionDefecto: Decision;
  onDecisionDefecto: (d: Decision) => void;
  decisiones: Record<string, Decision>;
  onDecision: (clave: string, d: Decision) => void;
}) {
  if (!grupos.length) return <Vacio texto="No hay duplicados: cada RUT tiene una sola marcación por día." />;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-muted/40 p-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium">Para todos los duplicados:</span>
          <SelectorDecision
            etiqueta="Decisión para todos los duplicados"
            valor={decisionDefecto}
            onChange={onDecisionDefecto}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{DESCRIPCION_DECISION[decisionDefecto]}</p>
      </div>

      <ul className="space-y-3">
        {grupos.map((g) => {
          const decision = decisiones[g.clave] ?? decisionDefecto;
          return (
            <li key={g.clave} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{g.nombre}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatearRut(g.rut)} · {formatearFecha(g.fecha)}
                  </p>
                </div>
                <SelectorDecision
                  etiqueta={`Decisión para ${g.nombre} el ${formatearFecha(g.fecha)}`}
                  valor={decision}
                  onChange={(d) => onDecision(g.clave, d)}
                />
              </div>
              <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">Guardado</p>
                  {g.guardadas.length ? (
                    g.guardadas.map((m) => (
                      <p key={m.id} className="tabular-nums">
                        {hhmm(m.horaEntrada)} – {salida(m)}
                      </p>
                    ))
                  ) : (
                    <p className="text-muted-foreground">Nada</p>
                  )}
                </div>
                <div>
                  <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">En el archivo</p>
                  {g.delArchivo.map((f) => (
                    <p key={f.fila} className="tabular-nums">
                      {hhmm(f.horaEntrada)} – {salida(f)}
                      <span className="ml-2 text-xs text-muted-foreground">fila {f.fila}</span>
                    </p>
                  ))}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
