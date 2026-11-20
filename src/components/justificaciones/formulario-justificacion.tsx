"use client";

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { SelectorMultiple } from "@/components/comunes/selector-multiple";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { UsuarioSesion } from "@/lib/auth/sesion";
import type { TipoConId } from "@/lib/datos/catalogos";
import { storageHabilitado } from "@/lib/firebase/cliente";
import {
  crearJustificaciones,
  editarJustificacion,
  type JustificacionListado,
  type TrabajadorBasico,
} from "@/lib/justificaciones/servicio";
import { formatearRut } from "@/lib/modelo/rut";

export interface ValoresIniciales {
  ruts: string[];
  desde: string;
  hasta: string;
}

const selectClase =
  "h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function FormularioJustificacion({
  abierto,
  onCerrar,
  onGuardado,
  usuario,
  trabajadores,
  tipos,
  editando,
  iniciales,
}: {
  abierto: boolean;
  onCerrar: () => void;
  onGuardado: () => void;
  usuario: UsuarioSesion;
  trabajadores: TrabajadorBasico[];
  tipos: TipoConId[];
  editando: JustificacionListado | null;
  iniciales: ValoresIniciales;
}) {
  const tiposActivos = tipos.filter((t) => t.activo || t.nombre === editando?.tipo);
  const [ruts, setRuts] = useState<string[]>(editando ? [editando.rut] : iniciales.ruts);
  const [desde, setDesde] = useState(editando?.desde ?? iniciales.desde);
  const [hasta, setHasta] = useState(editando && editando.hasta !== editando.desde ? editando.hasta : iniciales.hasta);
  const [tipo, setTipo] = useState(editando?.tipo ?? tiposActivos[0]?.nombre ?? "");
  const [observacion, setObservacion] = useState(editando?.observacion ?? "");
  const [adjunto, setAdjunto] = useState<File | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const fin = hasta || desde;
    if (!editando && ruts.length === 0) return setError("Elige al menos un trabajador.");
    if (!desde) return setError("Indica la fecha Desde.");
    if (fin < desde) return setError("La fecha Hasta no puede ser anterior a Desde.");
    if (!tipo) return setError("Elige el tipo de justificación.");
    if (adjunto && adjunto.size > 10 * 1024 * 1024) return setError("El adjunto no puede superar 10 MB.");

    setGuardando(true);
    try {
      if (editando) {
        await editarJustificacion({ usuario, j: editando, desde, hasta: fin, tipo, observacion });
        toast.success("Justificación actualizada");
      } else {
        const elegidos = trabajadores.filter((t) => ruts.includes(t.rut));
        await crearJustificaciones({ usuario, trabajadores: elegidos, desde, hasta: fin, tipo, observacion, adjunto });
        toast.success(elegidos.length === 1 ? "Justificación creada" : `${elegidos.length} justificaciones creadas`);
      }
      onGuardado();
    } catch (err) {
      console.error(err);
      setError(
        (err as { code?: string })?.code === "permission-denied"
          ? "No tienes permiso para justificar a este trabajador."
          : "No se pudo guardar. Inténtalo de nuevo.",
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={(o) => !o && !guardando && onCerrar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editando ? "Editar justificación" : "Nueva justificación"}</DialogTitle>
          <DialogDescription>
            {editando
              ? editando.nombre
              : "Puedes justificar varios días (Desde–Hasta) y a varios trabajadores a la vez."}
          </DialogDescription>
        </DialogHeader>

        <form id="form-justificacion" onSubmit={guardar} className="space-y-4">
          {!editando && (
            <SelectorMultiple
              etiqueta="Trabajadores"
              opciones={trabajadores.map((t) => ({ valor: t.rut, etiqueta: t.nombre, detalle: `${formatearRut(t.rut)} · ${t.supervisor}` }))}
              seleccion={ruts}
              onChange={setRuts}
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="j-desde">Desde</Label>
              <Input id="j-desde" type="date" required value={desde} onChange={(e) => setDesde(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="j-hasta">Hasta (opcional)</Label>
              <Input id="j-hasta" type="date" min={desde} value={hasta} onChange={(e) => setHasta(e.target.value)} />
            </div>
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">Si dejas Hasta vacío, se justifica solo el día Desde.</p>
          <div className="space-y-1.5">
            <Label htmlFor="j-tipo">Tipo</Label>
            <select id="j-tipo" className={selectClase} value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {tiposActivos.map((t) => (
                <option key={t.id} value={t.nombre}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="j-obs">Observación</Label>
            <Textarea
              id="j-obs"
              rows={3}
              maxLength={1000}
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
            />
          </div>
          {!editando && (
            <div className="space-y-1.5">
              <Label htmlFor="j-adj">Adjunto (opcional)</Label>
              <Input
                id="j-adj"
                type="file"
                accept="image/*,application/pdf"
                disabled={!storageHabilitado}
                onChange={(e) => setAdjunto(e.target.files?.[0] ?? null)}
              />
              {!storageHabilitado && (
                <p className="text-xs text-muted-foreground">
                  Los adjuntos están desactivados: Firebase Storage no está habilitado en el proyecto.
                </p>
              )}
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Button>
          <Button type="submit" form="form-justificacion" disabled={guardando}>
            {guardando && <Loader2 className="animate-spin" aria-hidden />}
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
