/** Lee hojas de un libro Excel por su nombre (sin importar mayúsculas, tildes ni espacios). */
import { read, utils } from "xlsx";

const normal = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

/**
 * Lee varias hojas abriendo el archivo una sola vez, y solo esas hojas (la plantilla trae otras
 * que no se usan y ocupan mucha memoria). Devuelve null en las que no existen.
 */
export function leerHojas(datos: ArrayBuffer | Uint8Array, nombresHojas: string[]): (unknown[][] | null)[] {
  const disponibles = nombresDeHojas(datos);
  const nombres = nombresHojas.map((buscado) => disponibles.find((n) => normal(n) === normal(buscado)));
  const sheets = nombres.filter((n) => n !== undefined);
  if (!sheets.length) return nombres.map(() => null);
  const libro = read(datos, { type: "array", raw: true, cellDates: false, dense: true, sheets });
  return nombres.map((n) =>
    // raw: true → números con todos sus decimales (p. ej. valor hora 3837,72), no el texto redondeado.
    n === undefined ? null : utils.sheet_to_json<unknown[]>(libro.Sheets[n], { header: 1, raw: true, defval: "" }),
  );
}

export function leerHoja(datos: ArrayBuffer | Uint8Array, nombreHoja: string): unknown[][] | null {
  return leerHojas(datos, [nombreHoja])[0];
}

export function nombresDeHojas(datos: ArrayBuffer | Uint8Array): string[] {
  return read(datos, { type: "array", bookSheets: true }).SheetNames;
}
