/**
 * Lee un archivo .xls, .xlsx o .csv con SheetJS y devuelve la primera hoja como matriz
 * de celdas en texto (sin conversión automática de fechas, para respetar dd/mm/aaaa).
 */
import { read, utils } from "xlsx";

export const EXTENSIONES_ACEPTADAS = [".xls", ".xlsx", ".csv"];

export function extensionValida(nombre: string): boolean {
  const n = nombre.toLowerCase();
  return EXTENSIONES_ACEPTADAS.some((e) => n.endsWith(e));
}

/** Texto de un CSV: UTF-8 si es válido; si no, Windows-1252 (Excel en español). */
function textoCsv(datos: ArrayBuffer | Uint8Array): string {
  const bytes = datos instanceof Uint8Array ? datos : new Uint8Array(datos);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export function leerLibro(datos: ArrayBuffer | Uint8Array, nombre: string): unknown[][] {
  const esCsv = nombre.toLowerCase().endsWith(".csv");
  const opciones = {
    raw: true, // no convertir textos a números/fechas
    cellDates: false,
    dense: true,
  } as const;
  const libro = esCsv
    ? read(textoCsv(datos), { ...opciones, type: "string" })
    : read(datos, { ...opciones, type: "array" });
  const hoja = libro.Sheets[libro.SheetNames[0]];
  if (!hoja) return [];
  return utils.sheet_to_json<unknown[]>(hoja, { header: 1, raw: true, defval: null, blankrows: true });
}
