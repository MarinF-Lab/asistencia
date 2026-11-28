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
  NOMBRES_DIA,
  valor100,
  valor50,
  type ConfigHorasExtras,
  type Tarifa,
} from "@/lib/horas-extras/modelo";
import { cargarConfigHE, cargarTarifas, guardarConfigHE, guardarTarifas } from "@/lib/horas-extras/servicio";
import { cargarTrabajadoresBasicos, type TrabajadorBasico } from "@/lib/justificaciones/servicio";
import { formatearRut } from "@/lib/modelo/rut";
import { pesos } from "./registro-he";

/** Regla del recargo 100%: días de la semana y feriados. */
function ReglaRecargo() {
  const { usuario } = useSesion();
  const [config, setConfig] = useState<ConfigHorasExtras | null>(null);
  const [guardado, setGuardado] = useState<ConfigHorasExtras | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    cargarConfigHE()
      .then((c) => {
        setConfig(c);
        setGuardado(c);
      })
      .catch(() => toast.error("No se pudo cargar la regla del 100%"));
  }, []);

  if (!config || !usuario) return <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />;
  const cambiado = JSON.stringify(config) !== JSON.stringify(guardado);
  // Orden lunes → domingo
  const orden = [1, 2, 3, 4, 5, 6, 0];

  async function guardar() {
    if (!usuario || !config) return;
    setGuardando(true);
    try {
      const dias = config.dias100.map((d) => NOMBRES_DIA[d].toLowerCase()).join(", ") || "ningún día";
      await guardarConfigHE(usuario, config, `Regla horas extras 100%: ${dias}${config.feriados100 ? " y feriados" : ""}.`);
      setGuardado(config);
      toast.success("Regla guardada");
    } catch {
      toast.error("No se pudo guardar");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div>
        <h3 className="font-medium">Recargo 100%</h3>
        <p className="text-sm text-muted-foreground">
          Días que se sugieren al 100% al registrar. El resto se sugiere al 50%. Siempre se puede cambiar en cada registro.
        </p>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {orden.map((d) => (
          <label key={d} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              checked={config.dias100.includes(d)}
              onChange={(e) =>
                setConfig({
                  ...config,
                  dias100: e.target.checked ? [...config.dias100, d].sort() : config.dias100.filter((x) => x !== d),
                })
              }
            />
            {NOMBRES_DIA[d]}
          </label>
        ))}
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            className="size-4 accent-[var(--primary)]"
            checked={config.feriados100}
            onChange={(e) => setConfig({ ...config, feriados100: e.target.checked })}
          />
          Feriados
        </label>
      </div>
      <Button size="sm" onClick={guardar} disabled={!cambiado || guardando}>
        {guardando ? <Loader2 className="animate-spin" /> : <Save />} Guardar regla
      </Button>
    </section>
  );
}

/** Tarifas por trabajador: importar desde la hoja VALOR HORA o editar a mano. */
function Tarifas() {
  const { usuario } = useSesion();
  const [trabajadores, setTrabajadores] = useState<TrabajadorBasico[] | null>(null);
  const [tarifas, setTarifas] = useState<Map<string, Tarifa>>(new Map());
  const [edicion, setEdicion] = useState<Record<string, { ficha: string; ordinaria: string }>>({});
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [importe, setImporte] = useState<{ tarifas: Tarifa[]; sinCoincidencia: { ficha: string; nombre: string }[] } | null>(null);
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
    const e = edicion[t.rut];
    const actual = tarifas.get(t.rut);
    const ordinaria = leerPesos(e?.ordinaria ?? actual?.ordinaria ?? "");
    const ficha = (e?.ficha ?? actual?.ficha ?? "").trim();
    if (!ordinaria) return toast.error("Indica el valor de la hora ordinaria.");
    try {
      await guardarTarifas(usuario, [{ rut: t.rut, nombre: t.nombre, ficha, ordinaria }], `Tarifa de ${t.nombre}: hora ordinaria ${pesos(ordinaria)}.`);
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
            Valor de la hora ordinaria. 50% = ordinaria × 1,5 · 100% = ordinaria × 2. {conTarifa} de {trabajadores?.length ?? 0} trabajadores con tarifa.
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
                <th>Hora ordinaria</th>
                <th className="text-right">50%</th>
                <th className="text-right">100%</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visibles.map((t) => {
                const actual = tarifas.get(t.rut);
                const e = edicion[t.rut];
                const ordinariaTxt = e?.ordinaria ?? (actual ? pesosEditable(actual.ordinaria) : "");
                const fichaTxt = e?.ficha ?? actual?.ficha ?? "";
                const vista = { rut: t.rut, nombre: t.nombre, ficha: fichaTxt, ordinaria: leerPesos(ordinariaTxt) };
                const cambiado = !!e && (leerPesos(e.ordinaria) !== (actual?.ordinaria ?? 0) || e.ficha !== (actual?.ficha ?? ""));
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
                        value={fichaTxt}
                        onChange={(ev) => setEdicion({ ...edicion, [t.rut]: { ficha: ev.target.value, ordinaria: ordinariaTxt } })}
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <Input
                        aria-label={`Hora ordinaria de ${t.nombre}`}
                        inputMode="numeric"
                        className="h-8 w-28"
                        placeholder="$"
                        value={ordinariaTxt}
                        onChange={(ev) => setEdicion({ ...edicion, [t.rut]: { ficha: fichaTxt, ordinaria: ev.target.value } })}
                      />
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-muted-foreground">{vista.ordinaria ? pesos(valor50(vista)) : "—"}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-muted-foreground">{vista.ordinaria ? pesos(valor100(vista)) : "—"}</td>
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

export function TarifasYRecargo() {
  return (
    <div className="space-y-4">
      <ReglaRecargo />
      <Tarifas />
    </div>
  );
}
