"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarClock, Copy, Loader2, Pencil, Save, Search, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSesion } from "@/lib/auth/sesion";
import { mensajeErrorCarga } from "@/lib/datos/periodo";
import {
  ORDEN_DIAS,
  proponerHorario,
  textoHorario,
  validarHorario,
  type HorarioSemanal,
  type PropuestaHorario,
  type TrabajadorHorario,
} from "@/lib/horas-extras/horario";
import { cargarHorarios, cargarMarcasTurno, guardarHorarios } from "@/lib/horas-extras/horarios-servicio";
import { NOMBRES_DIA } from "@/lib/horas-extras/modelo";
import { hoyISO, sumarDias } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import { cn } from "@/lib/utils";

/** Días de marcaciones que se miran para proponer horarios. */
const DIAS_PROPUESTA = 45;
export const HORARIO_VACIO: HorarioSemanal = Array(7).fill(null);

/** Editor del horario semanal de uno o varios trabajadores. */
export function DialogoHorario({
  trabajadores,
  inicial,
  aviso,
  onGuardar,
  onCerrar,
}: {
  trabajadores: TrabajadorHorario[];
  inicial: HorarioSemanal;
  aviso: string | null;
  onGuardar: (horario: HorarioSemanal | null) => Promise<boolean>;
  onCerrar: () => void;
}) {
  const [horario, setHorario] = useState<HorarioSemanal>(inicial);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const uno = trabajadores.length === 1 ? trabajadores[0] : null;

  const cambiar = (d: number, valor: HorarioSemanal[number]) => setHorario(horario.map((t, i) => (i === d ? valor : t)));

  async function enviar(valor: HorarioSemanal | null) {
    const problema = valor && validarHorario(valor);
    setError(problema || null);
    if (problema) return;
    setGuardando(true);
    if (!(await onGuardar(valor))) setGuardando(false);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !guardando && onCerrar()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Horario semanal</DialogTitle>
          <DialogDescription>
            {uno ? uno.nombre : `Se asignará el mismo horario a ${trabajadores.length} trabajadores y reemplazará el que tengan.`}
          </DialogDescription>
        </DialogHeader>

        <form
          id="form-horario"
          className="space-y-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            enviar(horario);
          }}
        >
          {aviso && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{aviso}</p>}
          {ORDEN_DIAS.map((d) => {
            const t = horario[d];
            const dia = NOMBRES_DIA[d];
            return (
              <div key={d} className="flex min-h-9 items-center gap-2">
                <label className="flex w-28 shrink-0 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--primary)]"
                    checked={!!t}
                    onChange={(e) => cambiar(d, e.target.checked ? { entrada: "08:00", salida: "16:30" } : null)}
                  />
                  {dia}
                </label>
                {t ? (
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <Input type="time" aria-label={`Entrada ${dia}`} value={t.entrada} onChange={(e) => cambiar(d, { ...t, entrada: e.target.value })} />
                    <span className="text-muted-foreground">a</span>
                    <Input type="time" aria-label={`Salida ${dia}`} value={t.salida} onChange={(e) => cambiar(d, { ...t, salida: e.target.value })} />
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">Libre</span>
                )}
              </div>
            );
          })}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!horario[1]}
            onClick={() => setHorario(horario.map((t, d) => (d >= 2 && d <= 5 && horario[1] ? { ...horario[1] } : t)))}
          >
            <Copy aria-hidden /> Copiar el lunes hasta el viernes
          </Button>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>

        <DialogFooter>
          {uno?.horario && (
            <Button
              variant="ghost"
              className="text-destructive sm:mr-auto"
              disabled={guardando}
              onClick={() => window.confirm(`¿Quitar el horario de ${uno.nombre}? No se borran sus horas extras.`) && enviar(null)}
            >
              Quitar horario
            </Button>
          )}
          <Button variant="outline" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Button>
          <Button type="submit" form="form-horario" disabled={guardando}>
            {guardando && <Loader2 className="animate-spin" aria-hidden />} Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Horario semanal de cada trabajador (solo administrador). */
export function HorariosTrabajadores() {
  const { usuario } = useSesion();
  const [trabajadores, setTrabajadores] = useState<TrabajadorHorario[] | null>(null);
  const [propuestas, setPropuestas] = useState<Map<string, PropuestaHorario | null> | null>(null);
  const [verPropuestas, setVerPropuestas] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [editando, setEditando] = useState<TrabajadorHorario[] | null>(null);

  useEffect(() => {
    if (!usuario) return;
    let vigente = true;
    cargarHorarios(usuario)
      .then((ts) => {
        if (!vigente) return;
        setTrabajadores(ts.filter((t) => t.activo));
        setError(null);
      })
      .catch((e) => vigente && setError(mensajeErrorCarga(e)));
    return () => {
      vigente = false;
    };
  }, [usuario, version]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toUpperCase();
    return (trabajadores ?? []).filter((t) => !q || `${t.nombre} ${t.rut} ${t.supervisor}`.toUpperCase().includes(q));
  }, [trabajadores, busqueda]);

  if (!usuario) return null;
  const sinHorario = (trabajadores ?? []).filter((t) => !t.horario);
  const listas = sinHorario.flatMap((t) => {
    const p = propuestas?.get(t.rut);
    return p && !p.faltan.length ? [{ t, horario: p.horario }] : [];
  });
  const porRevisar = sinHorario.filter((t) => !listas.some((l) => l.t.rut === t.rut));
  const grupos = new Map<string, string[]>();
  for (const l of listas) {
    const k = textoHorario(l.horario);
    grupos.set(k, [...(grupos.get(k) ?? []), l.t.nombre]);
  }
  const todosMarcados = visibles.length > 0 && visibles.every((t) => seleccion.includes(t.rut));

  async function proponer() {
    if (!usuario || !trabajadores) return;
    setOcupado(true);
    try {
      const hoy = hoyISO();
      const marcas = await cargarMarcasTurno(usuario, sumarDias(hoy, -DIAS_PROPUESTA), hoy);
      setPropuestas(new Map(trabajadores.map((t) => [t.rut, proponerHorario(marcas.filter((m) => m.rut === t.rut))])));
      setVerPropuestas(true);
    } catch (e) {
      toast.error(mensajeErrorCarga(e));
    } finally {
      setOcupado(false);
    }
  }

  async function guardar(cambios: { rut: string; horario: HorarioSemanal | null }[], detalle: string) {
    if (!usuario) return false;
    try {
      await guardarHorarios(usuario, cambios, detalle);
      toast.success(cambios.length === 1 ? "Horario actualizado" : `${cambios.length} horarios guardados`);
      setEditando(null);
      setSeleccion([]);
      setVersion((v) => v + 1);
      return true;
    } catch (e) {
      console.error(e);
      toast.error("No se pudo guardar el horario.");
      return false;
    }
  }

  async function guardarPropuestas() {
    setOcupado(true);
    const ok = await guardar(
      listas.map((l) => ({ rut: l.t.rut, horario: l.horario })),
      `Guardó el horario de ${listas.length} trabajadores, propuesto desde las marcaciones.`,
    );
    if (ok) setVerPropuestas(false);
    setOcupado(false);
  }

  const propuestaDe = editando?.length === 1 && !editando[0].horario ? propuestas?.get(editando[0].rut) : null;

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 className="font-medium">Horario de cada trabajador</h3>
          <p className="text-sm text-muted-foreground">
            Solo sirve para sugerir horas extras en días sin nada anotado. No cambia las horas de la plantilla ni las registradas a mano.
            {trabajadores && ` ${trabajadores.length - sinHorario.length} de ${trabajadores.length} trabajadores con horario.`}
          </p>
        </div>
        {sinHorario.length > 0 && (
          <Button variant="outline" onClick={proponer} disabled={ocupado}>
            {ocupado ? <Loader2 className="animate-spin" aria-hidden /> : <Wand2 aria-hidden />} Proponer desde las marcaciones
          </Button>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar los horarios</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {verPropuestas && sinHorario.length > 0 && (
        <Alert>
          <CalendarClock aria-hidden />
          <AlertTitle>
            {listas.length} horarios propuestos{porRevisar.length > 0 && ` · ${porRevisar.length} para completar a mano`}
          </AlertTitle>
          <AlertDescription className="space-y-2">
            <p>
              Se usó el turno más repetido de cada día en los últimos {DIAS_PROPUESTA} días. Revisa en especial a quienes cambian de turno entre
              semanas. Aún no se ha guardado nada.
            </p>
            <ul className="list-disc space-y-1 pl-4">
              {[...grupos].map(([texto, nombres]) => (
                <li key={texto}>
                  <span className="font-medium text-foreground">{texto}</span>: {nombres.length > 6 ? `${nombres.length} trabajadores` : nombres.join(", ")}
                </li>
              ))}
            </ul>
            {porRevisar.length > 0 && <p>Faltan turnos de lunes a viernes para: {porRevisar.map((t) => t.nombre).join(", ")}.</p>}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={guardarPropuestas} disabled={ocupado || listas.length === 0}>
                {ocupado ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />} Guardar {listas.length} horarios
              </Button>
              <Button size="sm" variant="outline" onClick={() => setVerPropuestas(false)} disabled={ocupado}>
                Cancelar
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Buscar trabajador"
            placeholder="Buscar por nombre, RUT o supervisor"
            className="pl-8"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        {seleccion.length > 0 && (
          <Button onClick={() => setEditando((trabajadores ?? []).filter((t) => seleccion.includes(t.rut)))}>
            <CalendarClock aria-hidden /> Asignar horario a {seleccion.length}
          </Button>
        )}
      </div>

      {!trabajadores && !error && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />}
      {trabajadores && (
        <div className="rounded-lg border">
          <label className="flex items-center gap-3 bg-muted px-3 py-2 text-sm font-medium">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              checked={todosMarcados}
              onChange={() => {
                const ruts = visibles.map((t) => t.rut);
                setSeleccion(todosMarcados ? seleccion.filter((r) => !ruts.includes(r)) : [...new Set([...seleccion, ...ruts])]);
              }}
            />
            Seleccionar los {visibles.length} de la lista
          </label>
          <ul className="divide-y border-t">
            {visibles.map((t) => (
              <li key={t.rut} className="flex items-center gap-3 px-3 py-2">
                <input
                  type="checkbox"
                  aria-label={`Seleccionar a ${t.nombre}`}
                  className="size-4 shrink-0 accent-[var(--primary)]"
                  checked={seleccion.includes(t.rut)}
                  onChange={(e) => setSeleccion(e.target.checked ? [...seleccion, t.rut] : seleccion.filter((r) => r !== t.rut))}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {t.nombre} <span className="text-xs font-normal text-muted-foreground">{formatearRut(t.rut)}</span>
                  </p>
                  <p className={cn("text-xs", t.horario ? "text-muted-foreground" : "text-amber-700")}>
                    {t.horario ? textoHorario(t.horario) : "Sin horario"}
                  </p>
                </div>
                <Button variant="ghost" size="icon" aria-label={`Editar horario de ${t.nombre}`} onClick={() => setEditando([t])}>
                  <Pencil />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {editando && (
        <DialogoHorario
          key={editando.map((t) => t.rut).join()}
          trabajadores={editando}
          inicial={(editando.length === 1 ? editando[0].horario : null) ?? propuestaDe?.horario ?? HORARIO_VACIO}
          aviso={
            propuestaDe?.faltan.length
              ? `Propuesto desde las marcaciones. Revisa los días sin datos: ${propuestaDe.faltan.map((d) => NOMBRES_DIA[d].toLowerCase()).join(", ")}.`
              : null
          }
          onCerrar={() => setEditando(null)}
          onGuardar={(horario) =>
            guardar(
              editando.map((t) => ({ rut: t.rut, horario })),
              `${horario ? `Horario ${textoHorario(horario)}` : "Quitó el horario"} (${editando.length === 1 ? editando[0].nombre : `${editando.length} trabajadores`}).`,
            )
          }
        />
      )}
    </section>
  );
}
