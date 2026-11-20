"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { VISUAL_ESTADO } from "@/components/estados/estado-visual";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { usePeriodo } from "@/lib/datos/use-periodo";
import { porcentajeAsistencia } from "@/lib/estados/porcentaje";
import { diaSemana, formatearFecha, hoyISO } from "@/lib/modelo/fechas";
import type { Estado } from "@/lib/modelo/tipos";
import { cn } from "@/lib/utils";
import { GraficoDiario } from "./grafico-diario";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

const TARJETAS: { titulo: string; estados: Estado[]; punto: string; filtro?: string }[] = [
  { titulo: "Presentes", estados: ["Presente"], punto: VISUAL_ESTADO.Presente.punto },
  { titulo: "En turno", estados: ["En turno"], punto: VISUAL_ESTADO["En turno"].punto },
  { titulo: "Ausentes", estados: ["Ausente"], punto: VISUAL_ESTADO.Ausente.punto },
  { titulo: "Faltas de marca", estados: ["Falta entrada", "Falta salida"], punto: "bg-amber-500" },
  { titulo: "Justificados", estados: ["Justificado"], punto: VISUAL_ESTADO.Justificado.punto },
];

export function PantallaPanel() {
  const hoy = hoyISO();
  const desde = `${hoy.slice(0, 7)}-01`;
  const { filas, error, cargando } = usePeriodo(desde, hoy);

  const conteoHoy = useMemo(() => {
    const c = new Map<Estado, number>();
    for (const f of filas) {
      const e = f.dias[f.dias.length - 1]?.estado;
      if (e) c.set(e, (c.get(e) ?? 0) + 1);
    }
    return c;
  }, [filas]);

  const totalesPeriodo = useMemo(() => {
    const t = { Presente: 0, "Falta entrada": 0, "Falta salida": 0, Ausente: 0, Justificado: 0 };
    for (const f of filas) for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += f.totales[k];
    return t;
  }, [filas]);
  const pct = porcentajeAsistencia(totalesPeriodo);
  const esperadosHoy = filas.filter((f) => {
    const e = f.dias[f.dias.length - 1]?.estado;
    return e && e !== "Libre";
  }).length;

  return (
    <div className="space-y-6">
      {error && (
        <Alert variant="destructive">
          <AlertTitle>No se pudo cargar el panel</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <section aria-labelledby="hoy">
        <div className="mb-3 flex items-baseline gap-2">
          <h2 id="hoy" className="text-lg font-semibold">
            Hoy
          </h2>
          <span className="text-sm text-muted-foreground">
            {DIAS[diaSemana(hoy)]} {formatearFecha(hoy)}
            {esperadosHoy > 0 && ` · ${esperadosHoy} trabajadores esperados`}
          </span>
          {cargando && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Cargando" />}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {TARJETAS.map((t) => {
            const n = t.estados.reduce((s, e) => s + (conteoHoy.get(e) ?? 0), 0);
            return (
              <div key={t.titulo} className="rounded-xl border p-4">
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <span className={cn("size-2.5 rounded-full", t.punto)} aria-hidden />
                  {t.titulo}
                </p>
                <p className="mt-1 text-3xl font-semibold tabular-nums">{cargando ? "–" : n}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="periodo" className="rounded-xl border p-4">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="periodo" className="text-lg font-semibold">
              Asistencia diaria
            </h2>
            <p className="text-sm text-muted-foreground">
              {formatearFecha(desde)} al {formatearFecha(hoy)}
              {pct !== null && ` · ${pct.toLocaleString("es-CL")}% de asistencia en el período`}
            </p>
          </div>
          <Link href="/control" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            Ver Control <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        {filas.length > 0 ? (
          <GraficoDiario filas={filas} desde={desde} hasta={hoy} />
        ) : (
          !cargando && <p className="py-8 text-center text-sm text-muted-foreground">Sin datos en este período.</p>
        )}
      </section>
    </div>
  );
}
