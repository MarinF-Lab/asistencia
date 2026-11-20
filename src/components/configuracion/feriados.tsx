"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { doc, writeBatch } from "firebase/firestore";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSesion } from "@/lib/auth/sesion";
import { auditarEnLote, cargarFeriados } from "@/lib/datos/catalogos";
import { db } from "@/lib/firebase/cliente";
import { COL } from "@/lib/modelo/colecciones";
import { diaCorto, formatearFecha, hoyISO } from "@/lib/modelo/fechas";
import type { Feriado } from "@/lib/modelo/tipos";
import { cn } from "@/lib/utils";

export function ConfigFeriados() {
  const { usuario } = useSesion();
  const [feriados, setFeriados] = useState<Feriado[] | null>(null);
  const [version, setVersion] = useState(0);
  const [anio, setAnio] = useState(hoyISO().slice(0, 4));
  const [fecha, setFecha] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    cargarFeriados()
      .then(setFeriados)
      .catch(() => toast.error("No se pudieron cargar los feriados"));
  }, [version]);

  const anios = useMemo(
    () => [...new Set([...(feriados ?? []).map((f) => f.fecha.slice(0, 4)), anio])].sort(),
    [feriados, anio],
  );
  const delAnio = (feriados ?? []).filter((f) => f.fecha.startsWith(anio));

  async function agregar(e: FormEvent) {
    e.preventDefault();
    if (!usuario || !fecha || !descripcion.trim()) return;
    setGuardando(true);
    try {
      const lote = writeBatch(db());
      lote.set(doc(db(), COL.feriados, fecha), { fecha, descripcion: descripcion.trim() });
      auditarEnLote(lote, usuario, "feriado.editar", `Agregó/actualizó el feriado ${formatearFecha(fecha)}: ${descripcion.trim()}.`);
      await lote.commit();
      setFecha("");
      setDescripcion("");
      setAnio(fecha.slice(0, 4));
      setVersion((v) => v + 1);
      toast.success("Feriado guardado");
    } catch {
      toast.error("No se pudo guardar el feriado");
    } finally {
      setGuardando(false);
    }
  }

  async function quitar(f: Feriado) {
    if (!usuario || !window.confirm(`¿Quitar el feriado ${formatearFecha(f.fecha)} (${f.descripcion})?`)) return;
    try {
      const lote = writeBatch(db());
      lote.delete(doc(db(), COL.feriados, f.fecha));
      auditarEnLote(lote, usuario, "feriado.editar", `Quitó el feriado ${formatearFecha(f.fecha)}: ${f.descripcion}.`);
      await lote.commit();
      setVersion((v) => v + 1);
    } catch {
      toast.error("No se pudo quitar el feriado");
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={agregar} className="flex flex-wrap items-end gap-2 rounded-xl border bg-muted/30 p-3">
        <label className="space-y-1">
          <span className="block text-xs text-muted-foreground">Fecha</span>
          <Input type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-40" />
        </label>
        <label className="min-w-48 flex-1 space-y-1">
          <span className="block text-xs text-muted-foreground">Descripción</span>
          <Input required maxLength={200} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Ej.: Elecciones" />
        </label>
        <Button type="submit" disabled={guardando}>
          {guardando ? <Loader2 className="animate-spin" /> : <Plus />} Agregar
        </Button>
      </form>

      <div className="flex flex-wrap gap-1" role="group" aria-label="Año">
        {anios.map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setAnio(a)}
            aria-pressed={a === anio}
            className={cn("rounded-md px-3 py-1 text-sm", a === anio ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
          >
            {a}
          </button>
        ))}
      </div>

      {!feriados ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />
      ) : delAnio.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay feriados en {anio}.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {delAnio.map((f) => (
            <li key={f.fecha} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="w-28 tabular-nums">
                <span className="text-muted-foreground">{diaCorto(f.fecha)}</span> {formatearFecha(f.fecha)}
              </span>
              <span className="flex-1">{f.descripcion}</span>
              <Button variant="ghost" size="icon" aria-label={`Quitar ${f.descripcion}`} onClick={() => quitar(f)}>
                <Trash2 className="text-destructive" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Los feriados cuentan como día Libre. Para corregir una descripción, agrega la misma fecha con el texto nuevo.
      </p>
    </div>
  );
}
