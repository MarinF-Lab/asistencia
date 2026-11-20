import type { Estado } from "@/lib/modelo/tipos";
import { cn } from "@/lib/utils";

/** Colores por estado: Presente verde, faltas de marca amarillo, Ausente rojo, Libre gris, En turno azul, Justificado morado. */
export const VISUAL_ESTADO: Record<Estado, { codigo: string; celda: string; punto: string }> = {
  Presente: { codigo: "P", celda: "bg-emerald-500 text-white", punto: "bg-emerald-500" },
  "En turno": { codigo: "T", celda: "bg-sky-500 text-white", punto: "bg-sky-500" },
  "Falta salida": { codigo: "FS", celda: "bg-amber-300 text-amber-950", punto: "bg-amber-300" },
  "Falta entrada": { codigo: "FE", celda: "bg-amber-300 text-amber-950", punto: "bg-amber-300" },
  Libre: { codigo: "L", celda: "bg-zinc-200 text-zinc-600", punto: "bg-zinc-300" },
  Ausente: { codigo: "A", celda: "bg-red-500 text-white", punto: "bg-red-500" },
  Justificado: { codigo: "J", celda: "bg-violet-500 text-white", punto: "bg-violet-500" },
};

export const ORDEN_LEYENDA: Estado[] = [
  "Presente",
  "En turno",
  "Falta entrada",
  "Falta salida",
  "Ausente",
  "Justificado",
  "Libre",
];

export function Leyenda({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground", className)}>
      {ORDEN_LEYENDA.map((e) => (
        <li key={e} className="flex items-center gap-1.5">
          <span
            className={cn(
              "inline-flex h-5 min-w-6 items-center justify-center rounded px-1 text-[10px] font-semibold",
              VISUAL_ESTADO[e].celda,
            )}
            aria-hidden
          >
            {VISUAL_ESTADO[e].codigo}
          </span>
          {e}
        </li>
      ))}
    </ul>
  );
}

export function InsigniaEstado({ estado, className }: { estado: Estado; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold",
        VISUAL_ESTADO[estado].celda,
        className,
      )}
    >
      {estado}
    </span>
  );
}
