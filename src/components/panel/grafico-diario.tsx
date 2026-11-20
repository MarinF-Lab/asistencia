"use client";

import { useMemo, useState } from "react";
import type { FilaTrabajador } from "@/lib/estados/estados";
import { diaCorto, formatearFecha, rangoFechas } from "@/lib/modelo/fechas";
import type { Estado } from "@/lib/modelo/tipos";
import { cn } from "@/lib/utils";

/** Series del gráfico, de abajo hacia arriba. Colores validados (ámbar más oscuro que en las celdas). */
const SERIES = [
  { id: "presente", nombre: "Presente", color: "#10b981", estados: ["Presente"] as Estado[] },
  { id: "turno", nombre: "En turno", color: "#0ea5e9", estados: ["En turno"] as Estado[] },
  { id: "faltas", nombre: "Falta de marca", color: "#f59e0b", estados: ["Falta entrada", "Falta salida"] as Estado[] },
  { id: "just", nombre: "Justificado", color: "#8b5cf6", estados: ["Justificado"] as Estado[] },
  { id: "aus", nombre: "Ausente", color: "#ef4444", estados: ["Ausente"] as Estado[] },
] as const;

interface Punto {
  fecha: string;
  valores: number[];
  total: number;
}

export function GraficoDiario({ filas, desde, hasta }: { filas: FilaTrabajador[]; desde: string; hasta: string }) {
  const puntos: Punto[] = useMemo(() => {
    return rangoFechas(desde, hasta).map((fecha, i) => {
      const valores = SERIES.map(() => 0);
      for (const f of filas) {
        const e = f.dias[i]?.estado;
        if (!e) continue;
        const s = SERIES.findIndex((x) => x.estados.includes(e));
        if (s >= 0) valores[s]++;
      }
      return { fecha, valores, total: valores.reduce((a, b) => a + b, 0) };
    });
  }, [filas, desde, hasta]);

  const max = Math.max(1, ...puntos.map((p) => p.total));
  const marcas = [0, Math.round(max / 2), max];
  const [activo, setActivo] = useState<number | null>(null);
  const alto = 180;

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Leyenda">
        {SERIES.map((s) => (
          <li key={s.id} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />
            {s.nombre}
          </li>
        ))}
      </ul>

      <div className="relative flex gap-2">
        {/* Eje Y */}
        <div className="relative w-6 shrink-0 text-right text-[10px] text-muted-foreground tabular-nums" style={{ height: alto }}>
          {marcas.map((m) => (
            <span key={m} className="absolute right-0 -translate-y-1/2" style={{ top: alto - (m / max) * alto }}>
              {m}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          {/* Grilla recesiva */}
          {marcas.map((m) => (
            <div key={m} className="absolute inset-x-0 border-t border-border/70" style={{ top: alto - (m / max) * alto }} aria-hidden />
          ))}

          <div className="relative flex items-end gap-[2px]" style={{ height: alto }} onMouseLeave={() => setActivo(null)}>
            {puntos.map((p, i) => (
              <button
                key={p.fecha}
                type="button"
                className="group relative flex h-full min-w-0 flex-1 flex-col-reverse justify-start focus-visible:outline-none"
                onMouseEnter={() => setActivo(i)}
                onFocus={() => setActivo(i)}
                onBlur={() => setActivo(null)}
                aria-label={`${formatearFecha(p.fecha)}: ${SERIES.map((s, j) => `${s.nombre} ${p.valores[j]}`).join(", ")}`}
              >
                {(() => {
                  const visibles = SERIES.map((s, j) => ({ s, v: p.valores[j] })).filter((x) => x.v > 0);
                  return visibles.map(({ s, v }, k) => (
                    <span
                      key={s.id}
                      className={cn("block w-full", k === visibles.length - 1 && "rounded-t-[4px]", k > 0 && "mb-[2px]")}
                      style={{ height: Math.max(2, (v / max) * alto - 2), background: s.color, opacity: activo === null || activo === i ? 1 : 0.45 }}
                    />
                  ));
                })()}
              </button>
            ))}
          </div>

          {/* Eje X */}
          <div className="mt-1 flex gap-[2px] text-[10px] text-muted-foreground tabular-nums">
            {puntos.map((p, i) => (
              <span key={p.fecha} className={cn("min-w-0 flex-1 text-center", i % 2 === 1 && "max-sm:invisible")}>
                {p.fecha.slice(8)}
              </span>
            ))}
          </div>

          {/* Tooltip */}
          {activo !== null && (
            <div
              className="pointer-events-none absolute top-0 z-10 w-40 rounded-lg border bg-popover p-2 text-xs shadow-md"
              style={{
                left: `clamp(0px, calc(${((activo + 0.5) / puntos.length) * 100}% - 5rem), calc(100% - 10rem))`,
              }}
              role="status"
            >
              <p className="mb-1 font-medium">
                {diaCorto(puntos[activo].fecha)} {formatearFecha(puntos[activo].fecha)}
              </p>
              {SERIES.map((s, j) => (
                <p key={s.id} className="flex items-center gap-1.5">
                  <span className="size-2 rounded-sm" style={{ background: s.color }} aria-hidden />
                  <span className="flex-1">{s.nombre}</span>
                  <span className="font-medium tabular-nums">{puntos[activo].valores[j]}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Ver como tabla</summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-lg border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted">
              <tr>
                <th className="px-2 py-1 text-left font-medium">Fecha</th>
                {SERIES.map((s) => (
                  <th key={s.id} className="px-2 py-1 text-right font-medium">
                    {s.nombre}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {puntos.map((p) => (
                <tr key={p.fecha} className="border-t">
                  <td className="px-2 py-1 tabular-nums">
                    {diaCorto(p.fecha)} {formatearFecha(p.fecha)}
                  </td>
                  {p.valores.map((v, j) => (
                    <td key={j} className="px-2 py-1 text-right tabular-nums">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
