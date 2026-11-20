"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FileCheck2, Loader2, Paperclip, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { puedeJustificar } from "@/lib/auth/permisos";
import { useSesion } from "@/lib/auth/sesion";
import { cargarTipos, type TipoConId } from "@/lib/datos/catalogos";
import { mensajeErrorCarga } from "@/lib/datos/periodo";
import {
  cargarJustificaciones,
  cargarTrabajadoresBasicos,
  eliminarJustificacion,
  type JustificacionListado,
  type TrabajadorBasico,
} from "@/lib/justificaciones/servicio";
import { formatearFecha, hoyISO, rangoFechas } from "@/lib/modelo/fechas";
import { FormularioJustificacion, type ValoresIniciales } from "./formulario-justificacion";

interface Datos {
  lista: JustificacionListado[];
  trabajadores: TrabajadorBasico[];
  tipos: TipoConId[];
}

export function PantallaJustificaciones() {
  const { usuario } = useSesion();
  const params = useSearchParams();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [busqueda, setBusqueda] = useState("");
  // Si viene desde Control (?rut=…&fecha=…), se abre el formulario con esos datos.
  const rutParam = params.get("rut");
  const fechaParam = params.get("fecha");
  const [form, setForm] = useState<{ editando: JustificacionListado | null; iniciales: ValoresIniciales } | null>(
    rutParam ? { editando: null, iniciales: { ruts: [rutParam], desde: fechaParam ?? hoyISO(), hasta: "" } } : null,
  );
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    if (!usuario) return;
    let vigente = true;
    Promise.all([cargarJustificaciones(usuario), cargarTrabajadoresBasicos(usuario), cargarTipos()])
      .then(([lista, trabajadores, tipos]) => vigente && setDatos({ lista, trabajadores, tipos }))
      .catch((e) => {
        console.error(e);
        if (vigente) setError(mensajeErrorCarga(e));
      });
    return () => {
      vigente = false;
    };
  }, [usuario, version]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const lista = datos?.lista ?? [];
    return q
      ? lista.filter((j) => `${j.nombre} ${j.rut} ${j.tipo} ${j.observacion}`.toLowerCase().includes(q))
      : lista;
  }, [datos, busqueda]);

  if (!usuario) return null;
  const editable = puedeJustificar(usuario.rol);

  function abrir(editando: JustificacionListado | null) {
    setFormKey((k) => k + 1);
    setForm({ editando, iniciales: { ruts: [], desde: hoyISO(), hasta: "" } });
  }

  async function eliminar(j: JustificacionListado) {
    if (!usuario) return;
    if (!window.confirm(`¿Eliminar la justificación de ${j.nombre} (${j.tipo})?`)) return;
    try {
      await eliminarJustificacion(usuario, j);
      toast.success("Justificación eliminada");
      setVersion((v) => v + 1);
    } catch (e) {
      console.error(e);
      toast.error("No se pudo eliminar.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Buscar justificaciones"
            placeholder="Buscar por trabajador, tipo u observación"
            className="pl-8"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        {editable && (
          <Button className="ml-auto" onClick={() => abrir(null)} disabled={!datos}>
            <Plus aria-hidden /> Nueva justificación
          </Button>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar las justificaciones</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!datos && !error && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />}

      {datos && visibles.length === 0 && (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-12 text-center">
          <FileCheck2 className="size-8 text-muted-foreground" aria-hidden />
          <p className="mt-3 font-medium">{busqueda ? "Sin resultados" : "Aún no hay justificaciones"}</p>
          {!busqueda && editable && (
            <p className="mt-1 text-sm text-muted-foreground">
              Usa “Nueva justificación”, o toca un día Ausente en Control y luego “Justificar”.
            </p>
          )}
        </div>
      )}

      {datos && visibles.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {visibles.map((j) => {
            const dias = rangoFechas(j.desde, j.hasta).length;
            return (
              <li key={j.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 p-3 sm:flex-nowrap">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{j.nombre}</p>
                  <p className="text-sm">
                    <span className="inline-flex items-center rounded-md bg-violet-100 px-1.5 py-0.5 text-xs font-medium text-violet-800">
                      {j.tipo}
                    </span>{" "}
                    <span className="tabular-nums text-muted-foreground">
                      {j.desde === j.hasta ? formatearFecha(j.desde) : `${formatearFecha(j.desde)} al ${formatearFecha(j.hasta)}`}
                      {dias > 1 && ` · ${dias} días`}
                    </span>
                  </p>
                  {j.observacion && <p className="mt-1 text-sm text-muted-foreground">{j.observacion}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">
                    Por {j.creadoPorNombre}
                    {j.creadoEn && ` el ${j.creadoEn.toLocaleDateString("es-CL")}`}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {j.adjuntoUrl && (
                    <a
                      href={j.adjuntoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted"
                      aria-label="Ver adjunto"
                    >
                      <Paperclip className="size-4" />
                    </a>
                  )}
                  {editable && (
                    <>
                      <Button variant="ghost" size="icon" aria-label={`Editar justificación de ${j.nombre}`} onClick={() => abrir(j)}>
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Eliminar justificación de ${j.nombre}`} onClick={() => eliminar(j)}>
                        <Trash2 className="text-destructive" />
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {form && datos && (
        <FormularioJustificacion
          key={formKey}
          abierto
          onCerrar={() => setForm(null)}
          onGuardado={() => {
            setForm(null);
            setVersion((v) => v + 1);
          }}
          usuario={usuario}
          trabajadores={datos.trabajadores}
          tipos={datos.tipos}
          editando={form.editando}
          iniciales={form.iniciales}
        />
      )}
    </div>
  );
}
