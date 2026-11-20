/**
 * Limpia un valor de texto importado:
 * - elimina caracteres nulos (\x00) que deja el UTF-16 mal decodificado del .xls,
 * - convierte espacios duros (CHAR 160) y saltos/tabs en espacios,
 * - elimina caracteres de control e invisibles (equivalente a CLEAN de Excel),
 * - colapsa espacios repetidos y recorta (equivalente a TRIM de Excel).
 */
export function limpiarTexto(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  return String(valor)
    .replace(/\u0000/g, "")
    .replace(/[   \t\r\n\v\f]/g, " ")
    .replace(/[\u0001-\u001F\u007F-\u009F​-‍⁠﻿]/g, "")
    .replace(/ {2,}/g, " ")
    .trim();
}

/** Igual que limpiarTexto, pero devuelve null si el resultado es vacío o "-". */
export function textoONulo(valor: unknown): string | null {
  const t = limpiarTexto(valor);
  return t === "" || t === "-" ? null : t;
}
