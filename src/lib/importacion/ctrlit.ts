/**
 * Enlace de descarga del reporte de asistencia de ctrlit (Buk Asistencia).
 * La descarga usa la sesión que la persona ya tiene abierta en ctrlit (el inicio de sesión
 * tiene reCAPTCHA, así que el servidor de esta app no puede descargarlo por su cuenta).
 */
import { sumarDias } from "@/lib/modelo/fechas";
import type { FechaISO } from "@/lib/modelo/tipos";

/** Identificador del reporte de asistencia de la empresa en ctrlit (aparece en el enlace). */
export const CTRLIT_REPORTE = process.env.NEXT_PUBLIC_CTRLIT_REPORTE ?? "45161";
const BASE = "https://app.ctrlit.cl/ctrl/csv/csvasistencia";

/** Arma el enlace para todas las áreas, contratos y especialidades entre dos fechas. */
export function enlaceCtrlit(desde: FechaISO, hasta: FechaISO, reporte = CTRLIT_REPORTE): string {
  const [ad, md, dd] = desde.split("-").map(Number);
  const [ah, mh, dh] = hasta.split("-").map(Number);
  const p = new URLSearchParams({
    desde: "date.struct",
    desde_day: String(dd),
    desde_month: String(md),
    desde_year: String(ad),
    hasta: "date.struct",
    hasta_day: String(dh),
    hasta_month: String(mh),
    hasta_year: String(ah),
    contrato: "",
    espe: "",
    art22: "todos",
    area: "", // vacío = todas las áreas
    sp: "",
    eq: "",
    dlc: "",
    dentroRecinto: "todos",
  });
  return `${BASE}/${reporte}?${p.toString()}`;
}

/** Enlace de la nómina de trabajadores (exportTrab): datos personales, ingreso y supervisor. */
export function enlaceNominaCtrlit(reporte = CTRLIT_REPORTE): string {
  return `https://app.ctrlit.cl/ctrl/csv/exportTrab/${reporte}?sp=`;
}

/**
 * Rango a descargar: desde el último día ya importado (se repite a propósito, porque ese día
 * suele quedar con salidas pendientes) hasta hoy. Sin datos previos: desde el día 1 del mes.
 * Nunca más de 62 días hacia atrás, para no pedir archivos enormes.
 */
export function rangoSugerido(ultimaFecha: FechaISO | null, hoy: FechaISO): { desde: FechaISO; hasta: FechaISO } {
  const minimo = sumarDias(hoy, -62);
  let desde = ultimaFecha ?? `${hoy.slice(0, 7)}-01`;
  if (desde > hoy) desde = hoy;
  if (desde < minimo) desde = minimo;
  return { desde, hasta: hoy };
}
