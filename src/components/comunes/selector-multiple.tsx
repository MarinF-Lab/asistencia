"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface Opcion {
  valor: string;
  etiqueta: string;
  detalle?: string;
}

/** Selección múltiple con búsqueda. Sin nada elegido = "Todos". */
export function SelectorMultiple({
  etiqueta,
  opciones,
  seleccion,
  onChange,
  buscable = true,
  ocultarEtiqueta = false,
  className,
}: {
  etiqueta: string;
  opciones: Opcion[];
  seleccion: string[];
  onChange: (valores: string[]) => void;
  buscable?: boolean;
  /** Para barras de herramientas: la etiqueta solo la leen los lectores de pantalla. */
  ocultarEtiqueta?: boolean;
  className?: string;
}) {
  const [q, setQ] = useState("");
  const filtradas = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? opciones.filter((o) => `${o.etiqueta} ${o.detalle ?? ""}`.toLowerCase().includes(t)) : opciones;
  }, [opciones, q]);

  const resumen =
    seleccion.length === 0
      ? "Todos"
      : seleccion.length === 1
        ? (opciones.find((o) => o.valor === seleccion[0])?.etiqueta ?? seleccion[0])
        : `${seleccion.length} seleccionados`;

  function alternar(valor: string) {
    onChange(seleccion.includes(valor) ? seleccion.filter((v) => v !== valor) : [...seleccion, valor]);
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      <span className={ocultarEtiqueta ? "sr-only" : "text-xs font-medium text-muted-foreground"}>{etiqueta}</span>
      <Popover>
        <PopoverTrigger
          className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-2.5 text-left text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label={`${etiqueta}: ${resumen}`}
        >
          <span className={cn("truncate", seleccion.length === 0 && "text-muted-foreground")}>
            {ocultarEtiqueta ? `${etiqueta}: ${resumen}` : resumen}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--anchor-width) min-w-64 p-2">
          {buscable && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                autoFocus
                placeholder="Buscar…"
                className="h-8 pl-7"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          )}
          <ul className="max-h-64 overflow-y-auto" role="listbox" aria-multiselectable>
            {filtradas.map((o) => (
              <li key={o.valor}>
                <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted">
                  <Checkbox checked={seleccion.includes(o.valor)} onCheckedChange={() => alternar(o.valor)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{o.etiqueta}</span>
                    {o.detalle && <span className="block truncate text-xs text-muted-foreground">{o.detalle}</span>}
                  </span>
                </label>
              </li>
            ))}
            {filtradas.length === 0 && <li className="px-2 py-3 text-center text-muted-foreground">Sin resultados</li>}
          </ul>
          {seleccion.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="flex items-center justify-center gap-1 rounded-md border-t pt-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="size-3" aria-hidden /> Quitar selección
            </button>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
