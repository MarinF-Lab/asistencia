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

export function leerLibro(datos: ArrayBuffer | Uint8Array, nombre: string): unknown[][] {
  const esCsv = nombre.toLowerCase().endsWith(".csv");
  const libro = read(datos, {
    type: "array",
    raw: true, // no convertir textos a números/fechas
    cellDates: false,
    dense: true,
    ...(esCsv ? { codepage: 65001 } : {}),
  });
  const hoja = libro.Sheets[libro.SheetNames[0]];
  if (!hoja) return [];
  return utils.sheet_to_json<unknown[]>(hoja, { header: 1, raw: true, defval: null, blankrows: true });
}
