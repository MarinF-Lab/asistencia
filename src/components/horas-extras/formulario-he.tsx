"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { SelectorMultiple } from "@/components/comunes/selector-multiple";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { UsuarioSesion } from "@/lib/auth/sesion";
import { recargoSugerido, validarHoras, NOMBRES_DIA, type ConfigHorasExtras } from "@/lib/horas-extras/modelo";
import { aprobarSugerencia, DiaYaAnotado, sugerenciasAprobadas } from "@/lib/horas-extras/horarios-servicio";
import { crearHorasExtras, editarHoraExtra, type HoraExtraListado } from "@/lib/horas-extras/servicio";
import type { TrabajadorBasico } from "@/lib/justificaciones/servicio";
import { diaSemana, hoyISO } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import { cn } from "@/lib/utils";

export interface Sugerencias {
  faenas: string[];
  cultivos: string[];
  cargos: string[];
}

/** Sugerencia que se revisa antes de aprobar: el trabajador y la fecha quedan fijos. */
export interface PropuestaHE {
  trabajador: Pick<TrabajadorBasico, "rut" | "nombre" | "supervisor" | "area">;
  fecha: string;
  horas: number;
  detalle: string;
}

/** Valores conocidos de la plantilla, para sugerir mientras no haya registros propios. */
export const SUGERENCIAS_BASE: Sugerencias = {
  faenas: ["VARIOS", "COSECHA", "RIEGO", "APLICACIÓN", "AZUFRE", "DOSIFICACION", "GRUA", "PATIO CARGA", "PALETIZADOR", "TALLER", "TRASLADO", "REPARACION", "MALLAS", "SECADO", "DESCARGA FERT."],
  cultivos: ["AGRICOLA", "ARANDANOS", "CEREZOS", "MANZANOS", "VIÑAS", "PERA", "CASETA"],
  cargos: ["JORNAL", "TRACTORISTA", "REGADOR", "DOSIFICADOR", "TALLER"],
};

const hhmm = (h: string | null) => (h ? h.slice(0, 5) : "");
const aHora = (v: string) => (v ? `${v}:00` : null);

export function FormularioHE({
  usuario,
  trabajadores,
  feriados,
  config,
  sugerencias,
  editando,
  propuesta = null,
  onCerrar,
  onGuardado,
}: {
  usuario: UsuarioSesion;
  trabajadores: TrabajadorBasico[];
  feriados: Map<string, string>;
  config: ConfigHorasExtras;
  sugerencias: Sugerencias;
  editando: HoraExtraListado | null;
  propuesta?: PropuestaHE | null;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const [ruts, setRuts] = useState<string[]>(editando ? [editando.rut] : []);
  const [fecha, setFecha] = useState(editando?.fecha ?? propuesta?.fecha ?? hoyISO());
  const horasIniciales = editando ? editando.horas50 + editando.horas100 : (propuesta?.horas ?? 1);
  const [horas, setHoras] = useState(String(horasIniciales).replace(".", ","));
  const [recargoManual, setRecargoManual] = useState<50 | 100 | null>(
    editando ? (editando.horas100 > 0 ? 100 : 50) : null,
  );
  const [entrada, setEntrada] = useState(hhmm(editando?.entrada ?? null));
  const [salida, setSalida] = useState(hhmm(editando?.salida ?? null));
  const [faena, setFaena] = useState(editando?.faena ?? "");
  const [cultivo, setCultivo] = useState(editando?.cultivo ?? "");
  const [cargo, setCargo] = useState(editando?.cargo ?? "");
  const [observacion, setObservacion] = useState(editando?.observacion ?? propuesta?.detalle ?? "");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Una sugerencia pertenece a un solo día: no se puede mover de fecha.
  const fechaFija = !!propuesta || editando?.origen === "sugerencia";
  const sugerido = recargoSugerido(fecha, feriados, config);
  const recargo = recargoManual ?? sugerido;
  const motivo =
    config.dias100.includes(diaSemana(fecha))
      ? NOMBRES_DIA[diaSemana(fecha)].toLowerCase()
      : config.feriados100 && feriados.has(fecha)
        ? `feriado: ${feriados.get(fecha)}`
        : "día normal";

  const listas = useMemo(
    () => ({
      faenas: [...new Set([...sugerencias.faenas, ...SUGERENCIAS_BASE.faenas])],
      cultivos: [...new Set([...sugerencias.cultivos, ...SUGERENCIAS_BASE.cultivos])],
      cargos: [...new Set([...sugerencias.cargos, ...SUGERENCIAS_BASE.cargos])],
    }),
    [sugerencias],
  );

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const h = Number(horas.replace(",", "."));
    const horas50 = recargo === 50 ? h : 0;
    const horas100 = recargo === 100 ? h : 0;
    const err = validarHoras(horas50, horas100);
    if (err) return setError(err);
    if (!editando && !propuesta && ruts.length === 0) return setError("Elige al menos un trabajador.");
    if (!fecha) return setError("Indica la fecha.");
    const comun = {
      fecha,
      horas50,
      horas100,
      entrada: aHora(entrada),
      salida: aHora(salida),
      faena: faena.trim().toUpperCase(),
      cultivo: cultivo.trim().toUpperCase(),
      cargo: cargo.trim().toUpperCase(),
      observacion,
    };
    setGuardando(true);
    try {
      if (propuesta) {
        const { rut, nombre, supervisor, area } = propuesta.trabajador;
        await aprobarSugerencia(usuario, { ...comun, rut, nombre, supervisor, area, origen: "sugerencia" });
        toast.success("Horas extras aprobadas");
        return onGuardado();
      }
      // Lo anotado manda: reemplaza las sugerencias aprobadas de ese mismo día (no se suman).
      const reemplaza =
        editando?.origen === "sugerencia" ? [] : await sugerenciasAprobadas(usuario, fecha, editando ? [editando.rut] : ruts);
      if (
        reemplaza.length &&
        !window.confirm(
          `Ese día ya tiene horas aprobadas desde una sugerencia para: ${reemplaza.map((h) => h.nombre).join(", ")}.\n\nLo que estás anotando las reemplazará. ¿Continuar?`,
        )
      )
        return;
      if (editando) {
        await editarHoraExtra(usuario, editando, comun, reemplaza);
        toast.success("Horas extras actualizadas");
      } else {
        const elegidos = trabajadores.filter((t) => ruts.includes(t.rut));
        await crearHorasExtras(
          usuario,
          elegidos.map((t) => ({ ...comun, rut: t.rut, nombre: t.nombre, supervisor: t.supervisor, area: t.area, origen: "manual" as const })),
          reemplaza,
        );
        toast.success(elegidos.length === 1 ? "Horas extras registradas" : `Registradas para ${elegidos.length} trabajadores`);
      }
      onGuardado();
    } catch (err2) {
      console.error(err2);
      setError(
        err2 instanceof DiaYaAnotado
          ? "Ese día ya tiene horas anotadas, así que no se aprobó la sugerencia. Cierra esta ventana y actualiza la lista."
          : (err2 as { code?: string })?.code === "permission-denied"
            ? "No tienes permiso para registrar horas a este trabajador."
            : "No se pudo guardar. Inténtalo de nuevo.",
      );
    } finally {
      setGuardando(false);
    }
  }

  const opcionRecargo = (valor: 50 | 100) => (
    <label
      className={cn(
        "flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm",
        recargo === valor ? "border-primary bg-primary/5 font-medium" : "hover:bg-muted",
      )}
    >
      <input
        type="radio"
        name="recargo"
        className="size-4 accent-[var(--primary)]"
        checked={recargo === valor}
        onChange={() => setRecargoManual(valor)}
      />
      {valor}%
    </label>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && !guardando && onCerrar()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editando ? "Editar horas extras" : propuesta ? "Revisar sugerencia" : "Registrar horas extras"}</DialogTitle>
          <DialogDescription>
            {propuesta
              ? `${propuesta.trabajador.nombre}. Ajusta las horas y completa la faena y el cultivo antes de aprobar.`
              : (editando?.nombre ?? "Puedes registrar las mismas horas a varios trabajadores a la vez.")}
          </DialogDescription>
        </DialogHeader>

        <form id="form-he" onSubmit={guardar} className="space-y-4">
          {!editando && !propuesta && (
            <SelectorMultiple
              etiqueta="Trabajadores"
              opciones={trabajadores.map((t) => ({ valor: t.rut, etiqueta: t.nombre, detalle: `${formatearRut(t.rut)} · ${t.supervisor}` }))}
              seleccion={ruts}
              onChange={setRuts}
            />
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="he-fecha">Fecha</Label>
              <Input
                id="he-fecha"
                type="date"
                required
                disabled={fechaFija}
                max={hoyISO()}
                value={fecha}
                onChange={(e) => {
                  setFecha(e.target.value);
                  setRecargoManual(null); // al cambiar la fecha vuelve a la sugerencia
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="he-horas">Horas extra</Label>
              <Input
                id="he-horas"
                inputMode="decimal"
                required
                value={horas}
                onChange={(e) => setHoras(e.target.value)}
                placeholder="Ej. 2 o 1,5"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-sm font-medium">Recargo</span>
            <div className="flex gap-2">
              {opcionRecargo(50)}
              {opcionRecargo(100)}
            </div>
            <p className="text-xs text-muted-foreground">
              Sugerido: {sugerido}% ({motivo}){recargoManual !== null && recargoManual !== sugerido && " · cambiado a mano"}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="he-entrada">Inicio (opcional)</Label>
              <Input id="he-entrada" type="time" value={entrada} onChange={(e) => setEntrada(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="he-salida">Término (opcional)</Label>
              <Input id="he-salida" type="time" value={salida} onChange={(e) => setSalida(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["Faena", faena, setFaena, "he-faenas", listas.faenas],
                ["Cultivo", cultivo, setCultivo, "he-cultivos", listas.cultivos],
                ["Cargo", cargo, setCargo, "he-cargos", listas.cargos],
              ] as const
            ).map(([titulo, valor, set, idLista, opciones]) => (
              <div key={titulo} className="space-y-1.5">
                <Label htmlFor={`${idLista}-in`}>{titulo}</Label>
                <Input id={`${idLista}-in`} list={idLista} value={valor} onChange={(e) => set(e.target.value)} maxLength={100} />
                <datalist id={idLista}>
                  {opciones.map((o) => (
                    <option key={o} value={o} />
                  ))}
                </datalist>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="he-obs">Observación</Label>
            <Textarea id="he-obs" rows={2} maxLength={1000} value={observacion} onChange={(e) => setObservacion(e.target.value)} />
          </div>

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
          <Button type="submit" form="form-he" disabled={guardando}>
            {guardando && <Loader2 className="animate-spin" aria-hidden />} {propuesta ? "Aprobar" : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
