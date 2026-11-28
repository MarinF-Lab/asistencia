import type { FechaISO } from "./tipos";

/** Nombres de colecciones: usar siempre estas constantes, nunca strings sueltos. */
export const COL = {
  trabajadores: "trabajadores",
  marcaciones: "marcaciones",
  justificaciones: "justificaciones",
  tiposJustificacion: "tiposJustificacion",
  feriados: "feriados",
  usuarios: "usuarios",
  auditoria: "auditoria",
  horasExtras: "horasExtras",
  tarifas: "tarifas",
  configuracion: "configuracion",
} as const;

/** Máximo de operaciones por batched write de Firestore. */
export const MAX_OPS_LOTE = 500;

/**
 * ID de una marcación: "RUT_AAAA-MM-DD"; si se elige "conservar ambos",
 * la segunda es "RUT_AAAA-MM-DD_2", la tercera "_3", etc.
 */
export function idMarcacion(rut: string, fecha: FechaISO, n = 1): string {
  const base = `${rut}_${fecha}`;
  return n > 1 ? `${base}_${n}` : base;
}

/** Separa un ID de marcación en sus partes. Devuelve null si no tiene el formato. */
export function parsearIdMarcacion(
  id: string,
): { rut: string; fecha: FechaISO; n: number } | null {
  const m = /^(\d{1,9}-[\dK])_(\d{4}-\d{2}-\d{2})(?:_(\d+))?$/.exec(id);
  if (!m) return null;
  return { rut: m[1], fecha: m[2], n: m[3] ? Number(m[3]) : 1 };
}

/** Slug estable para IDs de tipos de justificación ("Licencia médica" → "licencia-medica"). */
export function slug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
