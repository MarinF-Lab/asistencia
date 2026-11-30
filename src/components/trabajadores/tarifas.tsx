"use client";

import { useEffect, useMemo, useState } from "react";
import { FileSpreadsheet, Loader2, Save, Search } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSesion } from "@/lib/auth/sesion";
import { mensajeErrorCarga } from "@/lib/datos/periodo";
import {
  leerPesos,
  leerTarifasPlantilla,
  pesosEditable,
  validarTarifa,
  type Tarifa,
} from "@/lib/horas-extras/modelo";
import { cargarTarifas, guardarTarifas } from "@/lib/horas-extras/servicio";
import { cargarTrabajadoresBasicos, type TrabajadorBasico } from "@/lib/justificaciones/servicio";
import { formatearRut } from "@/lib/modelo/rut";
import { pesos } from "@/components/horas-extras/registro-he";

interface Edicion {
  ficha: string;
  valor50: string;
  valor100: string;
}

/** Tarifas por trabajador (hora al 50% y al 100%): importar desde la hoja VALOR HORA o editar a mano. */
export function TarifasTrabajadores() {
  const { usuario } = useSesion();
  const [trabajadores, setTrabajadores] = useState<TrabajadorBasico[] | null>(null);
  const [tarifas, setTarifas] = useState<Map<string, Tarifa>>(new Map());
  const [edicion, setEdicion] = useState<Record<string, Edicion>>({});
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [importe, setImporte] = useState<ReturnType<typeof leerTarifasPlantilla> | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!usuario) return;
    let vigente = true;
    Promise.all([cargarTrabajadoresBasicos(usuario), cargarTarifas()])
      .then(([ts, tf]) => {
        if (!vigente) return;
        setTrabajadores(ts);
        setTarifas(tf);
        setEdicion({});
      })
      .catch((e) => vigente && setError(mensajeErrorCarga(e)));
    return () => {
      vigente = false;
    };
  }, [usuario, version]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toUpperCase();
    return (trabajadores ?? []).filter((t) => !q || t.nombre.includes(q) || t.rut.includes(q) || (tarifas.get(t.rut)?.ficha ?? "") === q);
  }, [trabajadores, busqueda, tarifas]);

  /** Lo que se está escribiendo o, si no se ha tocado, lo guardado. */
  function edicionDe(rut: string): Edicion {
    const actual = tarifas.get(rut);
    return (
      edicion[rut] ?? {
        ficha: actual?.ficha ?? "",
        valor50: actual ? pesosEditable(actual.valor50) : "",
        valor100: actual ? pesosEditable(actual.valor100) : "",
      }
    );
  }

  if (!usuario) return null;
  const conTarifa = (trabajadores ?? []).filter((t) => tarifas.has(t.rut)).length;

  async function leerArchivo(f: File) {
    if (!trabajadores) return;
    try {
      const { leerHoja } = await import("@/lib/horas-extras/leer-hoja");
      const celdas = leerHoja(await f.arrayBuffer(), "VALOR HORA");
      if (!celdas) return toast.error("El archivo no tiene una hoja llamada VALOR HORA.");
      setImporte(leerTarifasPlantilla(celdas, trabajadores));
    } catch (e) {
      toast.error((e as Error).message || "No se pudo leer el archivo.");
    }
  }

  async function guardarImporte() {
    if (!usuario || !importe) return;
    setGuardando(true);
    try {
      await guardarTarifas(usuario, importe.tarifas, `Importó ${importe.tarifas.length} tarifas desde la hoja VALOR HORA.`);
      toast.success(`${importe.tarifas.length} tarifas guardadas`);
      setImporte(null);
      setVersion((v) => v + 1);
    } catch {
      toast.error("No se pudieron guardar las tarifas.");
    } finally {
      setGuardando(false);
    }
  }

  async function guardarFila(t: TrabajadorBasico) {
    if (!usuario) return;
    const e = edicionDe(t.rut);
    const valor50 = leerPesos(e.valor50);
    const valor100 = leerPesos(e.valor100);
    const problema = validarTarifa(valor50, valor100);
    if (problema) return toast.error(problema);
    try {
      await guardarTarifas(
        usuario,
        [{ rut: t.rut, nombre: t.nombre, ficha: e.ficha.trim(), valor50, valor100 }],
        `Tarifa de ${t.nombre}: 50% ${pesos(valor50)}, 100% ${pesos(valor100)}.`,
      );
      toast.success("Tarifa guardada");
      setVersion((v) => v + 1);
    } catch {
      toast.error("No se pudo guardar.");
    }
  }

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">Tarifas por trabajador</h3>
          <p className="text-sm text-muted-foreground">
            Valor de la hora extra al 50% y al 100%, como en las columnas F y G de la hoja VALOR HORA. {conTarifa} de {trabajadores?.length ?? 0} trabajadores con tarifa.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-muted">
          <FileSpreadsheet className="size-4" aria-hidden /> Importar hoja VALOR HORA
          <input
            type="file"
            accept=".xlsx,.xls"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) leerArchivo(f);
              e.target.value = "";
            }}
          />
        </label>
      </div>

      {importe && (
        <Alert>
          <FileSpreadsheet aria-hidden />
          <AlertTitle>
            {importe.tarifas.length} tarifas listas para guardar
            {importe.sinCoincidencia.length > 0 && ` · ${importe.sinCoincidencia.length} sin trabajador`}
          </AlertTitle>
          <AlertDescription className="space-y-2">
            {importe.sinCoincidencia.length > 0 && (
              <p>
                No se encontraron en la asistencia (asígnalas a mano si corresponde):{" "}
                {importe.sinCoincidencia.map((s) => `${s.nombre} (ficha ${s.ficha})`).join(", ")}.
              </p>
            )}
            {importe.sinValor.length > 0 && (
              <p>
                No se importarán porque falta el valor al 50% o al 100% (columnas F y G), o el del 100% es menor:{" "}
                {importe.sinValor.map((s) => `${s.nombre} (ficha ${s.ficha})`).join(", ")}.
              </p>
            )}
            <div className="flex gap-2">
              <Button size="sm" onClick={guardarImporte} disabled={guardando || importe.tarifas.length === 0}>
                {guardando ? <Loader2 className="animate-spin" /> : <Save />} Guardar {importe.tarifas.length} tarifas
              </Button>
              <Button size="sm" variant="outline" onClick={() => setImporte(null)}>
                Cancelar
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar las tarifas</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="relative w-full sm:w-72">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input aria-label="Buscar trabajador" placeholder="Buscar por nombre, RUT o ficha" className="pl-8" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      </div>

      {!trabajadores ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left">
              <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:font-medium [&>th]:whitespace-nowrap">
                <th>Trabajador</th>
                <th>Ficha</th>
                <th>Hora al 50%</th>
                <th>Hora al 100%</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visibles.map((t) => {
                const actual = tarifas.get(t.rut);
                const e = edicionDe(t.rut);
                const cambiar = (c: Partial<Edicion>) => setEdicion({ ...edicion, [t.rut]: { ...e, ...c } });
                const cambiado =
                  leerPesos(e.valor50) !== (actual?.valor50 ?? 0) ||
                  leerPesos(e.valor100) !== (actual?.valor100 ?? 0) ||
                  e.ficha !== (actual?.ficha ?? "");
                return (
                  <tr key={t.rut} className="border-t">
                    <td className="max-w-60 px-3 py-1.5">
                      <p className="truncate font-medium">{t.nombre}</p>
                      <p className="text-xs text-muted-foreground">{formatearRut(t.rut)}</p>
                    </td>
                    <td className="px-3 py-1.5">
                      <Input
                        aria-label={`Ficha de ${t.nombre}`}
                        className="h-8 w-20"
                        value={e.ficha}
                        onChange={(ev) => cambiar({ ficha: ev.target.value })}
                      />
                    </td>
                    {(["valor50", "valor100"] as const).map((campo) => (
                      <td key={campo} className="px-3 py-1.5">
                        <Input
                          aria-label={`Hora al ${campo === "valor50" ? "50%" : "100%"} de ${t.nombre}`}
                          inputMode="decimal"
                          className="h-8 w-28"
                          placeholder="$"
                          value={e[campo]}
                          onChange={(ev) => cambiar({ [campo]: ev.target.value })}
                        />
                      </td>
                    ))}
                    <td className="px-3 py-1.5 text-right">
                      {cambiado && (
                        <Button size="sm" onClick={() => guardarFila(t)}>
                          <Save /> Guardar
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
