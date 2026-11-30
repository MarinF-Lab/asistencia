"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { puedeJustificar } from "@/lib/auth/permisos";
import { useSesion } from "@/lib/auth/sesion";
import { cargarFeriados } from "@/lib/datos/catalogos";
import { mensajeErrorCarga } from "@/lib/datos/periodo";
import { montoHE, type ConfigHorasExtras, type Tarifa } from "@/lib/horas-extras/modelo";
import {
  cargarConfigHE,
  cargarHorasExtras,
  cargarTarifas,
  eliminarHoraExtra,
  type HoraExtraListado,
} from "@/lib/horas-extras/servicio";
import { cargarTrabajadoresBasicos, type TrabajadorBasico } from "@/lib/justificaciones/servicio";
import { diaCorto, formatearFecha, hoyISO, sumarDias } from "@/lib/modelo/fechas";
import { cn } from "@/lib/utils";
import { FormularioHE, type Sugerencias } from "./formulario-he";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const pesos = (n: number) => `$ ${Math.round(n).toLocaleString("es-CL")}`;
export const horasTxt = (n: number) => n.toLocaleString("es-CL", { maximumFractionDigits: 1 });
const hhmm = (h: string | null) => (h ? h.slice(0, 5) : "");

export function limitesMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  const sig = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
  return { desde: `${mes}-01`, hasta: sumarDias(sig, -1) };
}
export function moverMes(mes: string, d: number) {
  const [a, m] = mes.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1 + d, 1));
  return `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, "0")}`;
}
export const nombreMes = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1]} ${a}`;
};

interface Catalogos {
  trabajadores: TrabajadorBasico[];
  feriados: Map<string, string>;
  config: ConfigHorasExtras;
  tarifas: Map<string, Tarifa> | null;
}

export function RegistroHE() {
  const { usuario } = useSesion();
  const [mes, setMes] = useState(hoyISO().slice(0, 7));
  const { desde, hasta } = limitesMes(mes);
  const [lista, setLista] = useState<{ clave: string; datos: HoraExtraListado[] } | null>(null);
  const [cat, setCat] = useState<Catalogos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [busqueda, setBusqueda] = useState("");
  const [form, setForm] = useState<{ editando: HoraExtraListado | null; key: number } | null>(null);
  const clave = `${desde}|${version}`;

  useEffect(() => {
    if (!usuario) return;
    let vigente = true;
    const conPesos = usuario.rol !== "supervisor";
    Promise.all([
      cargarTrabajadoresBasicos(usuario),
      cargarFeriados(),
      cargarConfigHE(),
      conPesos ? cargarTarifas() : Promise.resolve(null),
    ])
      .then(([trabajadores, feriados, config, tarifas]) => {
        if (vigente)
          setCat({ trabajadores, feriados: new Map(feriados.map((f) => [f.fecha, f.descripcion])), config, tarifas });
      })
      .catch((e) => vigente && setError(mensajeErrorCarga(e)));
    return () => {
      vigente = false;
    };
  }, [usuario, version]);

  useEffect(() => {
    if (!usuario) return;
    let vigente = true;
    cargarHorasExtras(usuario, desde, hasta)
      .then((datos) => vigente && setLista({ clave, datos }))
      .catch((e) => {
        console.error(e);
        if (vigente) setError(mensajeErrorCarga(e));
      });
    return () => {
      vigente = false;
    };
  }, [usuario, desde, hasta, clave]);

  const datos = lista?.clave === clave ? lista.datos : null;
  const visibles = useMemo(() => {
    const q = busqueda.trim().toUpperCase();
    return (datos ?? []).filter(
      (h) => !q || `${h.nombre} ${h.area} ${h.faena} ${h.cultivo} ${h.cargo}`.toUpperCase().includes(q),
    );
  }, [datos, busqueda]);

  const totales = useMemo(() => {
    let h50 = 0;
    let h100 = 0;
    let monto = 0;
    let sinTarifa = 0;
    for (const h of visibles) {
      h50 += h.horas50;
      h100 += h.horas100;
      if (cat?.tarifas) {
        const m = montoHE(h, cat.tarifas.get(h.rut));
        if (m === null) sinTarifa++;
        else monto += m;
      }
    }
    return { h50, h100, monto, sinTarifa };
  }, [visibles, cat]);

  const sugerencias: Sugerencias = useMemo(() => {
    const u = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
    return {
      faenas: u((datos ?? []).map((h) => h.faena)),
      cultivos: u((datos ?? []).map((h) => h.cultivo)),
      cargos: u((datos ?? []).map((h) => h.cargo)),
    };
  }, [datos]);

  if (!usuario) return null;
  const editable = puedeJustificar(usuario.rol);

  async function eliminar(h: HoraExtraListado) {
    if (!usuario || !window.confirm(`¿Eliminar ${horasTxt(h.horas50 + h.horas100)} h extra de ${h.nombre} del ${formatearFecha(h.fecha)}?`)) return;
    try {
      await eliminarHoraExtra(usuario, h);
      toast.success("Registro eliminado");
      setVersion((v) => v + 1);
    } catch {
      toast.error("No se pudo eliminar.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Mes anterior" onClick={() => setMes(moverMes(mes, -1))}>
            <ChevronLeft />
          </Button>
          <span className="min-w-36 text-center font-medium capitalize">{nombreMes(mes)}</span>
          <Button variant="outline" size="icon" aria-label="Mes siguiente" onClick={() => setMes(moverMes(mes, 1))}>
            <ChevronRight />
          </Button>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Buscar" placeholder="Buscar trabajador, fundo, faena…" className="pl-8" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        {editable && (
          <Button className="sm:ml-auto" disabled={!cat} onClick={() => setForm({ editando: null, key: Date.now() })}>
            <Plus aria-hidden /> Registrar horas extras
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border p-3">
          <p className="text-xs text-muted-foreground">Horas al 50%</p>
          <p className="text-2xl font-semibold tabular-nums">{horasTxt(totales.h50)}</p>
        </div>
        <div className="rounded-xl border p-3">
          <p className="text-xs text-muted-foreground">Horas al 100%</p>
          <p className="text-2xl font-semibold tabular-nums">{horasTxt(totales.h100)}</p>
        </div>
        <div className="rounded-xl border p-3">
          <p className="text-xs text-muted-foreground">Total horas</p>
          <p className="text-2xl font-semibold tabular-nums">{horasTxt(totales.h50 + totales.h100)}</p>
        </div>
        {cat?.tarifas && (
          <div className="rounded-xl border p-3">
            <p className="text-xs text-muted-foreground">Total a pagar</p>
            <p className="text-2xl font-semibold tabular-nums">{pesos(totales.monto)}</p>
            {totales.sinTarifa > 0 && <p className="text-xs text-amber-700">{totales.sinTarifa} registros sin tarifa</p>}
          </div>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar las horas extras</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!datos && !error && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />}

      {datos && visibles.length === 0 && (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-12 text-center">
          <Clock className="size-8 text-muted-foreground" aria-hidden />
          <p className="mt-3 font-medium">Sin horas extras en {nombreMes(mes)}</p>
          {editable && <p className="mt-1 text-sm text-muted-foreground">Usa “Registrar horas extras” para agregar.</p>}
        </div>
      )}

      {visibles.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {visibles.map((h) => {
            const monto = cat?.tarifas ? montoHE(h, cat.tarifas.get(h.rut)) : undefined;
            return (
              <li key={h.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 p-3 sm:flex-nowrap">
                <div className="w-20 shrink-0 text-sm tabular-nums">
                  <span className="text-muted-foreground">{diaCorto(h.fecha)}</span> {formatearFecha(h.fecha).slice(0, 5)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{h.nombre}</p>
                  <p className="text-xs text-muted-foreground">
                    {[h.area, h.faena || "Sin faena", h.cultivo, h.cargo].filter(Boolean).join(" · ")}
                    {(h.entrada || h.salida) && ` · ${hhmm(h.entrada)}–${hhmm(h.salida)}`}
                    {h.origen !== "manual" && ` · ${h.origen === "plantilla" ? "desde plantilla" : "sugerida"}`}
                  </p>
                  {h.observacion && <p className="mt-0.5 text-sm text-muted-foreground">{h.observacion}</p>}
                </div>
                <div className="text-right">
                  <span
                    className={cn(
                      "inline-flex rounded-md px-2 py-0.5 text-sm font-semibold tabular-nums",
                      h.horas100 > 0 ? "bg-orange-100 text-orange-800" : "bg-teal-100 text-teal-800",
                    )}
                  >
                    {horasTxt(h.horas50 + h.horas100)} h · {h.horas100 > 0 ? (h.horas50 > 0 ? "mixto" : "100%") : "50%"}
                  </span>
                  {monto !== undefined && (
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">{monto === null ? "sin tarifa" : pesos(monto)}</p>
                  )}
                </div>
                {editable && (
                  <div className="flex items-center">
                    <Button variant="ghost" size="icon" aria-label={`Editar horas de ${h.nombre}`} onClick={() => setForm({ editando: h, key: Date.now() })}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Eliminar horas de ${h.nombre}`} onClick={() => eliminar(h)}>
                      <Trash2 className="text-destructive" />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {form && cat && (
        <FormularioHE
          key={form.key}
          usuario={usuario}
          trabajadores={cat.trabajadores}
          feriados={cat.feriados}
          config={cat.config}
          sugerencias={sugerencias}
          editando={form.editando}
          onCerrar={() => setForm(null)}
          onGuardado={() => {
            setForm(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}
