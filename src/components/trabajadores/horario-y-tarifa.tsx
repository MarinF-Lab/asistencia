"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { pesos } from "@/components/horas-extras/registro-he";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSesion } from "@/lib/auth/sesion";
import { mensajeErrorCarga } from "@/lib/datos/periodo";
import { leerHorario, textoHorario, type HorarioSemanal } from "@/lib/horas-extras/horario";
import { guardarHorarios } from "@/lib/horas-extras/horarios-servicio";
import { leerPesos, pesosEditable, validarTarifa, type Tarifa } from "@/lib/horas-extras/modelo";
import { cargarTarifa, guardarTarifas } from "@/lib/horas-extras/servicio";
import type { Trabajador } from "@/lib/modelo/tipos";
import { DialogoHorario, HORARIO_VACIO } from "./horarios";

type Ficha = Trabajador & { rut: string };

/**
 * Horario y tarifa en la ficha. El horario lo ven todos los que pueden abrir la ficha; la tarifa,
 * solo administrador y consulta (las reglas impiden leerla a los supervisores). Edita el administrador.
 */
export function HorarioYTarifa({ t, onGuardado }: { t: Ficha; onGuardado: () => void }) {
  const { usuario } = useSesion();
  if (!usuario) return null;
  const admin = usuario.rol === "admin";
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <HorarioFicha t={t} editable={admin} onGuardado={onGuardado} />
      {(admin || usuario.rol === "consulta") && <TarifaFicha t={t} editable={admin} />}
    </div>
  );
}

function HorarioFicha({ t, editable, onGuardado }: { t: Ficha; editable: boolean; onGuardado: () => void }) {
  const { usuario } = useSesion();
  const [editando, setEditando] = useState(false);
  const horario = leerHorario(t.horario);

  async function guardar(nuevo: HorarioSemanal | null) {
    if (!usuario) return false;
    try {
      await guardarHorarios(usuario, [{ rut: t.rut, horario: nuevo }], `${nuevo ? `Horario ${textoHorario(nuevo)}` : "Quitó el horario"} (${t.nombre}).`);
      toast.success("Horario actualizado");
      setEditando(false);
      onGuardado();
      return true;
    } catch (e) {
      console.error(e);
      toast.error("No se pudo guardar el horario.");
      return false;
    }
  }

  return (
    <section className="rounded-xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">Horario</h2>
        {editable && (
          <Button variant="ghost" size="icon" aria-label="Editar horario" onClick={() => setEditando(true)}>
            <Pencil />
          </Button>
        )}
      </div>
      {horario ? (
        <ul className="text-sm">
          {textoHorario(horario)
            .split(" · ")
            .map((x) => (
              <li key={x}>{x}</li>
            ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Sin horario</p>
      )}
      {editando && (
        <DialogoHorario
          trabajadores={[{ rut: t.rut, nombre: t.nombre, supervisor: t.supervisor, area: t.area, activo: t.activo, horario }]}
          inicial={horario ?? HORARIO_VACIO}
          aviso={null}
          onGuardar={guardar}
          onCerrar={() => setEditando(false)}
        />
      )}
    </section>
  );
}

function TarifaFicha({ t, editable }: { t: Ficha; editable: boolean }) {
  const { usuario } = useSesion();
  // undefined: cargando; null: sin tarifa.
  const [tarifa, setTarifa] = useState<Tarifa | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [edicion, setEdicion] = useState<{ ficha: string; valor50: string; valor100: string } | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vigente = true;
    cargarTarifa(t.rut)
      .then((x) => vigente && setTarifa(x))
      .catch((e) => vigente && setError(mensajeErrorCarga(e)));
    return () => {
      vigente = false;
    };
  }, [t.rut]);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!usuario || !edicion) return;
    const valor50 = leerPesos(edicion.valor50);
    const valor100 = leerPesos(edicion.valor100);
    const problema = validarTarifa(valor50, valor100);
    if (problema) return toast.error(problema);
    const nueva: Tarifa = { rut: t.rut, nombre: t.nombre, ficha: edicion.ficha.trim(), valor50, valor100 };
    setGuardando(true);
    try {
      await guardarTarifas(usuario, [nueva], `Tarifa de ${t.nombre}: 50% ${pesos(valor50)}, 100% ${pesos(valor100)}.`);
      setTarifa(nueva);
      setEdicion(null);
      toast.success("Tarifa guardada");
    } catch (err) {
      console.error(err);
      toast.error("No se pudo guardar la tarifa.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="rounded-xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">Tarifa de horas extras</h2>
        {editable && tarifa !== undefined && !edicion && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Editar tarifa"
            onClick={() =>
              setEdicion({
                ficha: tarifa?.ficha ?? "",
                valor50: tarifa ? pesosEditable(tarifa.valor50) : "",
                valor100: tarifa ? pesosEditable(tarifa.valor100) : "",
              })
            }
          >
            <Pencil />
          </Button>
        )}
      </div>
      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : tarifa === undefined ? (
        <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Cargando" />
      ) : edicion ? (
        <form className="flex flex-wrap items-end gap-2" onSubmit={guardar}>
          <label className="space-y-1">
            <span className="block text-xs text-muted-foreground">Ficha</span>
            <Input className="w-20" value={edicion.ficha} onChange={(e) => setEdicion({ ...edicion, ficha: e.target.value })} />
          </label>
          {(["valor50", "valor100"] as const).map((campo) => (
            <label key={campo} className="space-y-1">
              <span className="block text-xs text-muted-foreground">{campo === "valor50" ? "Hora al 50%" : "Hora al 100%"}</span>
              <Input
                className="w-28"
                inputMode="decimal"
                placeholder="$"
                value={edicion[campo]}
                onChange={(e) => setEdicion({ ...edicion, [campo]: e.target.value })}
              />
            </label>
          ))}
          <Button type="submit" disabled={guardando}>
            {guardando && <Loader2 className="animate-spin" aria-hidden />} Guardar
          </Button>
          <Button type="button" variant="outline" disabled={guardando} onClick={() => setEdicion(null)}>
            Cancelar
          </Button>
        </form>
      ) : tarifa ? (
        <ul className="text-sm">
          <li>Hora al 50%: {pesos(tarifa.valor50)}</li>
          <li>Hora al 100%: {pesos(tarifa.valor100)}</li>
          <li className="text-muted-foreground">Ficha: {tarifa.ficha || "—"}</li>
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Sin tarifa</p>
      )}
    </section>
  );
}
