/**
 * Filtros y armado de la vista Consulta (una fila por trabajador y día). Módulo puro:
 * también lo usa la exportación a Excel/PDF.
 */
import type { FilaTrabajador, TrabajadorEstado } from "@/lib/estados/estados";
import { diaCorto, formatearFecha } from "@/lib/modelo/fechas";
import type { Estado, FechaISO, Hora } from "@/lib/modelo/tipos";

export interface Filtros {
  supervisores: string[];
  areas: string[];
  estados: Estado[];
  ruts: string[];
  desde: FechaISO;
  hasta: FechaISO;
  /** Rango de fecha de ingreso del trabajador ("" = sin límite). */
  ingresoDesde?: FechaISO | "";
  ingresoHasta?: FechaISO | "";
}

export interface FilaConsulta {
  rut: string;
  nombre: string;
  area: string;
  supervisor: string;
  fecha: FechaISO;
  dia: string;
  estado: Estado;
  justificacion: string;
  observacion: string;
  entrada: Hora | null;
  salida: Hora | null;
  fechaSalida: FechaISO | null;
  minutos: number | null;
}

export interface GrupoConsulta {
  trabajador: TrabajadorEstado;
  filas: FilaConsulta[];
  minutos: number;
}

const pasa = <T>(lista: T[], valor: T) => lista.length === 0 || lista.includes(valor);

/** Estados que indican un problema de asistencia (los días justificados no cuentan). */
export const ESTADOS_PROBLEMA = ["Falta entrada", "Falta salida", "Ausente"] as const;

/** true si el trabajador tiene al menos un día con falta de marcación o ausencia en el período. */
export function tieneProblemas(fila: Pick<FilaTrabajador, "totales">): boolean {
  return ESTADOS_PROBLEMA.some((e) => fila.totales[e] > 0);
}

/** true si la fecha de ingreso está dentro del rango (los extremos vacíos no limitan). */
export function pasaIngreso(fechaIngreso: FechaISO, desde?: FechaISO | "", hasta?: FechaISO | ""): boolean {
  return (!desde || fechaIngreso >= desde) && (!hasta || fechaIngreso <= hasta);
}

/** Texto del filtro de ingreso, o null si no hay filtro. */
export function describirIngreso(desde?: FechaISO | "", hasta?: FechaISO | ""): string | null {
  if (desde && hasta) return `Ingreso: ${formatearFecha(desde)} al ${formatearFecha(hasta)}`;
  if (desde) return `Ingreso: desde ${formatearFecha(desde)}`;
  if (hasta) return `Ingreso: hasta ${formatearFecha(hasta)}`;
  return null;
}

export function filtrarTrabajador(
  t: TrabajadorEstado,
  f: Pick<Filtros, "supervisores" | "areas" | "ruts" | "ingresoDesde" | "ingresoHasta">,
) {
  return (
    pasa(f.supervisores, t.supervisor) &&
    pasa(f.areas, t.area) &&
    pasa(f.ruts, t.rut) &&
    pasaIngreso(t.fechaIngreso, f.ingresoDesde, f.ingresoHasta)
  );
}

/** Agrupa por trabajador las filas por día que cumplen los filtros (omite días sin estado). */
export function armarConsulta(filas: FilaTrabajador[], f: Filtros): GrupoConsulta[] {
  const grupos: GrupoConsulta[] = [];
  for (const { trabajador: t, dias } of filas) {
    if (!filtrarTrabajador(t, f)) continue;
    const lista: FilaConsulta[] = [];
    for (const d of dias) {
      if (!d.estado || d.fecha < f.desde || d.fecha > f.hasta || !pasa(f.estados, d.estado)) continue;
      lista.push({
        rut: t.rut,
        nombre: t.nombre,
        area: t.area,
        supervisor: t.supervisor,
        fecha: d.fecha,
        dia: diaCorto(d.fecha),
        estado: d.estado,
        justificacion: d.justificacion?.tipo ?? "",
        observacion: d.justificacion?.observacion ?? "",
        entrada: d.entrada,
        salida: d.salida,
        fechaSalida: d.fechaSalida,
        minutos: d.minutos,
      });
    }
    if (lista.length)
      grupos.push({ trabajador: t, filas: lista, minutos: lista.reduce((s, x) => s + (x.minutos ?? 0), 0) });
  }
  return grupos;
}

/** Valores distintos (ordenados) para los selectores de filtros. */
export function opcionesFiltros(trabajadores: TrabajadorEstado[]) {
  const unicos = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  return {
    supervisores: unicos(trabajadores.map((t) => t.supervisor)),
    areas: unicos(trabajadores.map((t) => t.area)),
    trabajadores: [...trabajadores].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
  };
}
