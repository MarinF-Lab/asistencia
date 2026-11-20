import { limpiarTexto } from "./texto";

/**
 * Normaliza un RUT chileno: quita puntos, espacios y caracteres extraños,
 * deja el guion antes del DV y la K en mayúscula. "18.426.111-1" → "18426111-1".
 * Devuelve "" si no parece un RUT.
 */
export function normalizarRut(valor: unknown): string {
  const limpio = limpiarTexto(valor).toUpperCase().replace(/[^0-9K]/g, "");
  if (limpio.length < 2) return "";
  const cuerpo = limpio.slice(0, -1).replace(/^0+/, "");
  const dv = limpio.slice(-1);
  if (!/^\d{1,9}$/.test(cuerpo)) return "";
  return `${cuerpo}-${dv}`;
}

/** Calcula el dígito verificador (módulo 11) de un cuerpo de RUT. */
export function calcularDv(cuerpo: string): string {
  let suma = 0;
  let factor = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return "0";
  if (resto === 10) return "K";
  return String(resto);
}

/** Indica si un RUT (normalizado o no) tiene un dígito verificador correcto. */
export function rutValido(valor: unknown): boolean {
  const rut = normalizarRut(valor);
  if (!rut) return false;
  const [cuerpo, dv] = rut.split("-");
  return calcularDv(cuerpo) === dv;
}

/** Formato de visualización con puntos: "18426111-1" → "18.426.111-1". */
export function formatearRut(rut: string): string {
  const n = normalizarRut(rut);
  if (!n) return rut;
  const [cuerpo, dv] = n.split("-");
  return `${cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${dv}`;
}
