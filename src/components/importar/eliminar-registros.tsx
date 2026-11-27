"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Loader2, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { SelectorMultiple } from "@/components/comunes/selector-multiple";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useSesion } from "@/lib/auth/sesion";
import { mensajeErrorCarga } from "@/lib/datos/periodo";
import { buscarMarcaciones, eliminarMarcaciones, type MarcacionBorrable } from "@/lib/importacion/eliminar";
import { formatearFecha, hoyISO } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import { cn } from "@/lib/utils";

const PALABRA = "ELIMINAR";
const n = (x: number) => x.toLocaleString("es-CL");

/**
 * Sección para borrar marcaciones por rango de fechas (y opcionalmente por área o trabajador).
 * Muestra cuántas se borrarán y exige escribir ELIMINAR para confirmar.
 */
export function EliminarRegistros() {
  const { usuario } = useSesion();
  const hoy = hoyISO();
  const [abierto, setAbierto] = useState(false);
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState(hoy);
  const [encontradas, setEncontradas] = useState<{ clave: string; lista: MarcacionBorrable[] } | null>(null);
  const [areas, setAreas] = useState<string[]>([]);
  const [ruts, setRuts] = useState<string[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [confirmacion, setConfirmacion] = useState("");
  const [avance, setAvance] = useState<{ hechas: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const clave = `${desde}|${hasta}`;
  const vigentes = encontradas?.clave === clave ? encontradas.lista : null;

  const opciones = useMemo(() => {
    const lista = vigentes ?? [];
    const areasU = [...new Set(lista.map((m) => m.area).filter(Boolean))].sort();
    const trab = new Map(lista.map((m) => [m.rut, m.nombre]));
    return {
      areas: areasU.map((a) => ({ valor: a, etiqueta: a })),
      trabajadores: [...trab]
        .sort((a, b) => a[1].localeCompare(b[1], "es"))
        .map(([rut, nombre]) => ({ valor: rut, etiqueta: nombre, detalle: formatearRut(rut) })),
    };
  }, [vigentes]);

  const aBorrar = useMemo(
    () =>
      (vigentes ?? []).filter(
        (m) => (areas.length === 0 || areas.includes(m.area)) && (ruts.length === 0 || ruts.includes(m.rut)),
      ),
    [vigentes, areas, ruts],
  );
  const nTrab = new Set(aBorrar.map((m) => m.rut)).size;
  const nDias = new Set(aBorrar.map((m) => m.fecha)).size;

  async function buscar() {
    setError(null);
    setBuscando(true);
    setAreas([]);
    setRuts([]);
    setConfirmacion("");
    try {
      setEncontradas({ clave, lista: await buscarMarcaciones(desde, hasta) });
    } catch (e) {
      console.error(e);
      setError(mensajeErrorCarga(e));
    } finally {
      setBuscando(false);
    }
  }

  async function eliminar() {
    if (!usuario || confirmacion.trim().toUpperCase() !== PALABRA || aBorrar.length === 0) return;
    const filtros = [
      areas.length ? `áreas ${areas.join(", ")}` : null,
      ruts.length ? `${ruts.length} trabajador(es) elegidos` : null,
    ].filter(Boolean);
    const detalle = `Eliminó ${n(aBorrar.length)} marcaciones de ${n(nTrab)} trabajadores entre ${formatearFecha(desde)} y ${formatearFecha(hasta)}${filtros.length ? ` (${filtros.join("; ")})` : ""}.`;
    setAvance({ hechas: 0, total: aBorrar.length });
    try {
      await eliminarMarcaciones(
        usuario,
        aBorrar.map((m) => m.id),
        detalle,
        { desde, hasta, areas, ruts, cantidad: aBorrar.length },
        (hechas, total) => setAvance({ hechas, total }),
      );
      toast.success(`${n(aBorrar.length)} marcaciones eliminadas`);
      setEncontradas(null);
      setConfirmacion("");
    } catch (e) {
      console.error(e);
      toast.error("La eliminación se interrumpió. Busca de nuevo para ver lo que quedó.");
    } finally {
      setAvance(null);
    }
  }

  return (
    <section className="rounded-xl border border-red-200">
      <button
        type="button"
        onClick={() => setAbierto(!abierto)}
        aria-expanded={abierto}
        className="flex w-full items-center gap-2 px-4 py-3 text-left"
      >
        <Trash2 className="size-4 text-red-600" aria-hidden />
        <span className="flex-1 font-medium">Eliminar registros</span>
        <span className="text-xs text-muted-foreground">Borra marcaciones importadas</span>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", abierto && "rotate-180")} aria-hidden />
      </button>

      {abierto && (
        <div className="space-y-4 border-t px-4 py-4">
          <p className="text-sm text-muted-foreground">
            Borra las marcaciones (entradas y salidas) de un rango de fechas. No borra trabajadores ni justificaciones. Si te
            equivocas, vuelve a importar el archivo de esas fechas para recuperarlas.
          </p>

          <div className="flex flex-wrap items-end gap-2">
            <label className="space-y-1">
              <span className="block text-xs text-muted-foreground">Desde</span>
              <Input type="date" max={hasta} value={desde} onChange={(e) => e.target.value && setDesde(e.target.value)} className="w-40" />
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-muted-foreground">Hasta</span>
              <Input type="date" min={desde} value={hasta} onChange={(e) => e.target.value && setHasta(e.target.value)} className="w-40" />
            </label>
            <Button variant="outline" onClick={buscar} disabled={buscando || !!avance}>
              {buscando ? <Loader2 className="animate-spin" /> : <Search />} Buscar
            </Button>
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertTitle>No se pudo buscar</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {vigentes && vigentes.length === 0 && (
            <p className="text-sm text-muted-foreground">No hay marcaciones entre esas fechas.</p>
          )}

          {vigentes && vigentes.length > 0 && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectorMultiple etiqueta="Solo estas áreas (opcional)" buscable={false} opciones={opciones.areas} seleccion={areas} onChange={setAreas} />
                <SelectorMultiple etiqueta="Solo estos trabajadores (opcional)" opciones={opciones.trabajadores} seleccion={ruts} onChange={setRuts} />
              </div>

              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-900">
                Se eliminarán <strong>{n(aBorrar.length)}</strong> marcaciones de <strong>{n(nTrab)}</strong> trabajadores en{" "}
                <strong>{n(nDias)}</strong> {nDias === 1 ? "día" : "días"} ({formatearFecha(desde)} al {formatearFecha(hasta)}).
                Esta acción no se puede deshacer.
              </div>

              {avance ? (
                <div className="space-y-1">
                  <Progress value={Math.round((avance.hechas / avance.total) * 100)} aria-label="Avance de la eliminación" />
                  <p className="text-xs text-muted-foreground">
                    Eliminando {n(avance.hechas)} de {n(avance.total)}… No cierres esta página.
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap items-end gap-2">
                  <label className="space-y-1">
                    <span className="block text-xs text-muted-foreground">
                      Para confirmar, escribe <strong>{PALABRA}</strong>
                    </span>
                    <Input
                      value={confirmacion}
                      onChange={(e) => setConfirmacion(e.target.value)}
                      className="w-48"
                      autoComplete="off"
                      aria-label={`Escribe ${PALABRA} para confirmar`}
                    />
                  </label>
                  <Button
                    variant="destructive"
                    onClick={eliminar}
                    disabled={confirmacion.trim().toUpperCase() !== PALABRA || aBorrar.length === 0}
                  >
                    <Trash2 /> Eliminar {n(aBorrar.length)} marcaciones
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
