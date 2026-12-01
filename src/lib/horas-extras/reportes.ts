/**
 * Cálculos de los reportes de horas extras. Módulo puro (sin Firebase).
 *
 * `tarifas` es null para los supervisores: en ese caso no se calcula ningún monto. El monto es la
 * suma de los montos de cada registro (ya redondeados), igual que en la pestaña Registro.
 */
import type { FechaISO } from "@/lib/modelo/tipos";
import { montoHE, type HoraExtra, type Tarifa } from "./modelo";

export type RegistroReporte = Pick<
  HoraExtra,
  "rut" | "nombre" | "area" | "faena" | "cultivo" | "cargo" | "fecha" | "horas50" | "horas100"
>;
export type Tarifas = Map<string, Tarifa> | null;

/** Misma búsqueda que la pestaña Registro. */
export function filtrarRegistros<T extends RegistroReporte>(registros: T[], busqueda: string): T[] {
  const q = busqueda.trim().toUpperCase();
  return registros.filter((h) => !q || `${h.nombre} ${h.area} ${h.faena} ${h.cultivo} ${h.cargo}`.toUpperCase().includes(q));
}

export interface ResumenTrabajador {
  rut: string;
  nombre: string;
  tarifa: Tarifa | null;
  horas50: number;
  horas100: number;
  /** null si no se pueden ver montos o si el trabajador no tiene tarifa. */
  monto: number | null;
}

export function resumirPorTrabajador(registros: RegistroReporte[], tarifas: Tarifas): ResumenTrabajador[] {
  const porRut = new Map<string, ResumenTrabajador>();
  for (const h of registros) {
    const tarifa = tarifas?.get(h.rut) ?? null;
    const r = porRut.get(h.rut) ?? { rut: h.rut, nombre: h.nombre, tarifa, horas50: 0, horas100: 0, monto: tarifa && 0 };
    r.horas50 += h.horas50;
    r.horas100 += h.horas100;
    if (r.monto !== null) r.monto += montoHE(h, tarifa ?? undefined) ?? 0;
    porRut.set(h.rut, r);
  }
  return [...porRut.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || a.rut.localeCompare(b.rut));
}

export function totalizar(resumen: ResumenTrabajador[]) {
  const t = { horas50: 0, horas100: 0, monto: 0 };
  for (const r of resumen) {
    t.horas50 += r.horas50;
    t.horas100 += r.horas100;
    t.monto += r.monto ?? 0;
  }
  return t;
}

export interface HorasDia {
  horas50: number;
  horas100: number;
}

/** Horas de cada trabajador por día. Solo incluye los días que tienen horas (como la hoja POR DIA). */
export function resumirPorDia(registros: RegistroReporte[]) {
  const porFecha = new Map<FechaISO, HorasDia>();
  const porPersona = new Map<string, Map<FechaISO, HorasDia>>();
  const sumar = (m: Map<FechaISO, HorasDia>, h: RegistroReporte) => {
    const d = m.get(h.fecha) ?? { horas50: 0, horas100: 0 };
    m.set(h.fecha, { horas50: d.horas50 + h.horas50, horas100: d.horas100 + h.horas100 });
  };
  for (const h of registros) {
    sumar(porFecha, h);
    const dias = porPersona.get(h.rut) ?? new Map<FechaISO, HorasDia>();
    sumar(dias, h);
    porPersona.set(h.rut, dias);
  }
  return { fechas: [...porFecha.keys()].sort(), porFecha, porPersona };
}
