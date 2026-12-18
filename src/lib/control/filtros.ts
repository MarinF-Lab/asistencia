/**
 * Filtros de la pantalla Control (matriz mensual). Módulo puro: también lo usan la
 * exportación a Excel/PDF y el listado de Trabajadores.
 */
import type { FilaTrabajador, TrabajadorEstado } from "@/lib/estados/estados";
import { formatearFecha } from "@/lib/modelo/fechas";
import type { FechaISO } from "@/lib/modelo/tipos";

export interface FiltrosControl {
  busqueda: string;
  /** Personal elegido (vacío = todos). */
  ruts: string[];
  supervisores: string[];
  areas: string[];
  /** Rango de fecha de ingreso ("" = sin límite). */
  ingresoDesde: FechaISO | "";
  ingresoHasta: FechaISO | "";
  soloProblemas: boolean;
}

export const FILTROS_VACIOS: FiltrosControl = {
  busqueda: "",
  ruts: [],
  supervisores: [],
  areas: [],
  ingresoDesde: "",
  ingresoHasta: "",
  soloProblemas: false,
};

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

const pasa = <T>(lista: T[], valor: T) => lista.length === 0 || lista.includes(valor);

/** Filas que cumplen todos los filtros, en el mismo orden. */
export function filtrarControl(filas: FilaTrabajador[], f: FiltrosControl): FilaTrabajador[] {
  const q = f.busqueda.trim().toUpperCase();
  return filas.filter((fila) => {
    const t = fila.trabajador;
    return (
      pasa(f.ruts, t.rut) &&
      pasa(f.supervisores, t.supervisor) &&
      pasa(f.areas, t.area) &&
      pasaIngreso(t.fechaIngreso, f.ingresoDesde, f.ingresoHasta) &&
      (!q || t.nombre.includes(q) || t.rut.includes(q)) &&
      (!f.soloProblemas || tieneProblemas(fila))
    );
  });
}

/** Filtros aplicados, en texto, para el encabezado de la exportación (sin la búsqueda). */
export function describirFiltrosControl(f: FiltrosControl, visibles: number): string[] {
  return [
    f.ruts.length ? `Personal seleccionado: ${visibles} trabajadores` : null,
    f.supervisores.length ? `Supervisor: ${f.supervisores.join(", ")}` : null,
    f.areas.length ? `Área: ${f.areas.join(", ")}` : null,
    describirIngreso(f.ingresoDesde, f.ingresoHasta),
    f.soloProblemas ? "Solo trabajadores con faltas de marcación o ausencias" : null,
  ].filter((x): x is string => !!x);
}

/** Valores distintos y ordenados de supervisor y área, para los selectores. */
export function opcionesFiltros(trabajadores: Pick<TrabajadorEstado, "supervisor" | "area">[]) {
  const unicos = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  return {
    supervisores: unicos(trabajadores.map((t) => t.supervisor)),
    areas: unicos(trabajadores.map((t) => t.area)),
  };
}
