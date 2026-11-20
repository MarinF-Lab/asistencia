import type { ReactNode } from "react";
import { Construction } from "lucide-react";

export function Encabezado({
  titulo,
  descripcion,
  acciones,
}: {
  titulo: string;
  descripcion?: string;
  acciones?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {descripcion && <p className="mt-1 text-sm text-muted-foreground">{descripcion}</p>}
      </div>
      {acciones}
    </div>
  );
}

/** Marcador para pantallas que se construyen en fases posteriores. */
export function EnConstruccion({ fase, detalle }: { fase: number; detalle: string }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed bg-muted/30 px-6 py-14 text-center">
      <Construction className="size-8 text-muted-foreground" aria-hidden />
      <p className="mt-3 font-medium">Se construye en la Fase {fase}</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{detalle}</p>
    </div>
  );
}
