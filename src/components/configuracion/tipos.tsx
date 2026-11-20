"use client";

import { useEffect, useState, type FormEvent } from "react";
import { doc, writeBatch } from "firebase/firestore";
import { Loader2, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSesion } from "@/lib/auth/sesion";
import { auditarEnLote, cargarTipos, type TipoConId } from "@/lib/datos/catalogos";
import { db } from "@/lib/firebase/cliente";
import { COL, slug } from "@/lib/modelo/colecciones";

export function ConfigTipos() {
  const { usuario } = useSesion();
  const [tipos, setTipos] = useState<TipoConId[] | null>(null);
  const [nombres, setNombres] = useState<Record<string, string>>({});
  const [nuevo, setNuevo] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    cargarTipos()
      .then((t) => {
        setTipos(t);
        setNombres(Object.fromEntries(t.map((x) => [x.id, x.nombre])));
      })
      .catch(() => toast.error("No se pudieron cargar los tipos"));
  }, [version]);

  async function guardar(t: TipoConId, cambios: Partial<TipoConId>, detalle: string) {
    if (!usuario) return;
    try {
      const lote = writeBatch(db());
      lote.set(doc(db(), COL.tiposJustificacion, t.id), { nombre: t.nombre, orden: t.orden, activo: t.activo, ...cambios });
      auditarEnLote(lote, usuario, "tipoJustificacion.editar", detalle);
      await lote.commit();
      setVersion((v) => v + 1);
    } catch {
      toast.error("No se pudo guardar");
    }
  }

  async function agregar(e: FormEvent) {
    e.preventDefault();
    const nombre = nuevo.trim();
    if (!usuario || !nombre || !tipos) return;
    const id = slug(nombre);
    if (tipos.some((t) => t.id === id)) return toast.error("Ese tipo ya existe");
    await guardar(
      { id, nombre, orden: Math.max(0, ...tipos.map((t) => t.orden)) + 1, activo: true },
      {},
      `Agregó el tipo de justificación "${nombre}".`,
    );
    setNuevo("");
  }

  return (
    <div className="space-y-4">
      <form onSubmit={agregar} className="flex flex-wrap items-end gap-2 rounded-xl border bg-muted/30 p-3">
        <label className="min-w-48 flex-1 space-y-1">
          <span className="block text-xs text-muted-foreground">Nuevo tipo</span>
          <Input required maxLength={100} value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder="Ej.: Día administrativo" />
        </label>
        <Button type="submit">
          <Plus /> Agregar
        </Button>
      </form>

      {!tipos ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />
      ) : (
        <ul className="divide-y rounded-xl border">
          {tipos.map((t) => {
            const cambiado = (nombres[t.id] ?? "").trim() !== t.nombre && (nombres[t.id] ?? "").trim() !== "";
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                <Input
                  aria-label={`Nombre de ${t.nombre}`}
                  className="min-w-40 flex-1"
                  value={nombres[t.id] ?? ""}
                  onChange={(e) => setNombres({ ...nombres, [t.id]: e.target.value })}
                />
                {cambiado && (
                  <Button
                    size="sm"
                    onClick={() =>
                      guardar(t, { nombre: nombres[t.id].trim() }, `Renombró el tipo "${t.nombre}" a "${nombres[t.id].trim()}".`)
                    }
                  >
                    <Save /> Guardar
                  </Button>
                )}
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--primary)]"
                    checked={t.activo}
                    onChange={(e) =>
                      guardar(t, { activo: e.target.checked }, `${e.target.checked ? "Activó" : "Desactivó"} el tipo "${t.nombre}".`)
                    }
                  />
                  Activo
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Los tipos desactivados no aparecen al crear justificaciones, pero se conservan en las ya registradas.
        Renombrar un tipo no cambia las justificaciones antiguas.
      </p>
    </div>
  );
}
