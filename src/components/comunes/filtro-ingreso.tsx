"use client";

import { CalendarRange, ChevronDown, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatearFecha } from "@/lib/modelo/fechas";
import type { FechaISO } from "@/lib/modelo/tipos";
import { cn } from "@/lib/utils";

export interface RangoIngreso {
  desde: FechaISO | "";
  hasta: FechaISO | "";
}

export function resumenIngreso({ desde, hasta }: RangoIngreso): string {
  if (desde && hasta) return `${formatearFecha(desde)} – ${formatearFecha(hasta)}`;
  if (desde) return `Desde ${formatearFecha(desde)}`;
  if (hasta) return `Hasta ${formatearFecha(hasta)}`;
  return "Cualquier fecha";
}

/** Campos "Ingreso desde / hasta" (vacío = sin límite). */
export function CamposIngreso({ valor, onChange }: { valor: RangoIngreso; onChange: (v: RangoIngreso) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">Ingreso desde</span>
        <Input
          type="date"
          value={valor.desde}
          max={valor.hasta || undefined}
          onChange={(e) => onChange({ ...valor, desde: e.target.value })}
        />
      </label>
      <label className="space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">Ingreso hasta</span>
        <Input
          type="date"
          value={valor.hasta}
          min={valor.desde || undefined}
          onChange={(e) => onChange({ ...valor, hasta: e.target.value })}
        />
      </label>
    </div>
  );
}

/** Botón compacto con un desplegable para filtrar por fecha de ingreso. */
export function FiltroIngreso({ valor, onChange }: { valor: RangoIngreso; onChange: (v: RangoIngreso) => void }) {
  const activo = !!(valor.desde || valor.hasta);
  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-2.5 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          activo && "border-primary text-primary",
        )}
        aria-label={`Fecha de ingreso: ${resumenIngreso(valor)}`}
      >
        <CalendarRange className="size-4" aria-hidden />
        <span className="whitespace-nowrap">Ingreso{activo ? `: ${resumenIngreso(valor)}` : ""}</span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 space-y-2 p-3">
        <CamposIngreso valor={valor} onChange={onChange} />
        {activo && (
          <button
            type="button"
            onClick={() => onChange({ desde: "", hasta: "" })}
            className="flex w-full items-center justify-center gap-1 border-t pt-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <X className="size-3" aria-hidden /> Quitar filtro de ingreso
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
