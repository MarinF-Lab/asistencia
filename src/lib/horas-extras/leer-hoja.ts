/** Lee una hoja de un libro Excel por su nombre (sin importar mayúsculas, tildes ni espacios). */
import { read, utils } from "xlsx";

const normal = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

export function leerHoja(datos: ArrayBuffer | Uint8Array, nombreHoja: string): unknown[][] | null {
  const libro = read(datos, { type: "array", raw: true, cellDates: false, dense: true });
  const nombre = libro.SheetNames.find((n) => normal(n) === normal(nombreHoja));
  if (!nombre) return null;
  // raw: true → números con todos sus decimales (p. ej. hora ordinaria 3834,64), no el texto redondeado.
  return utils.sheet_to_json<unknown[]>(libro.Sheets[nombre], { header: 1, raw: true, defval: "" });
}

export function nombresDeHojas(datos: ArrayBuffer | Uint8Array): string[] {
  return read(datos, { type: "array", bookSheets: true }).SheetNames;
}
