/**
 * Horas extras: tipos y cálculos puros (sin Firebase).
 *
 * - Cada registro es un trabajador en un día, con horas al 50% y/o al 100%.
 * - El recargo sugerido es 100% en los días configurados (por defecto domingos) y en feriados;
 *   el resto 50%. Quien registra puede cambiarlo.
 * - Tarifas por trabajador: hora ordinaria; 50% = ordinaria × 1,5; 100% = ordinaria × 2
 *   (como la hoja VALOR HORA de la plantilla).
 */
import { diaSemana } from "@/lib/modelo/fechas";
import { limpiarTexto } from "@/lib/modelo/texto";
import type { FechaISO, Hora } from "@/lib/modelo/tipos";

export type OrigenHE = "manual" | "plantilla" | "sugerencia";

/** horasExtras/{autoId} */
export interface HoraExtra<T = unknown> {
  rut: string;
  nombre: string;
  supervisor: string;
  area: string;
  fecha: FechaISO;
  horas50: number;
  horas100: number;
  faena: string;
  cultivo: string;
  cargo: string;
  entrada: Hora | null;
  salida: Hora | null;
  observacion: string;
  origen: OrigenHE;
  creadoPor: string;
  creadoPorNombre: string;
  creadoEn: T;
  actualizadoPor: string | null;
  actualizadoEn: T | null;
}

/** tarifas/{rut} — solo administrador y consulta las leen. */
export interface Tarifa {
  rut: string;
  nombre: string;
  ficha: string;
  /** Valor de la hora ordinaria en pesos. */
  ordinaria: number;
}

/** configuracion/horasExtras */
export interface ConfigHorasExtras {
  /** Días de la semana con recargo 100% (0 = domingo … 6 = sábado). */
  dias100: number[];
  /** Si los feriados van al 100%. */
  feriados100: boolean;
}

export const CONFIG_HE_DEFECTO: ConfigHorasExtras = { dias100: [0], feriados100: true };
export const NOMBRES_DIA = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export const FACTOR_50 = 1.5;
export const FACTOR_100 = 2;

/** Recargo sugerido para una fecha según la configuración. */
export function recargoSugerido(
  fecha: FechaISO,
  feriados: Set<FechaISO> | Map<FechaISO, string>,
  config: ConfigHorasExtras = CONFIG_HE_DEFECTO,
): 50 | 100 {
  if (config.dias100.includes(diaSemana(fecha))) return 100;
  if (config.feriados100 && feriados.has(fecha)) return 100;
  return 50;
}

export function valor50(t: Tarifa) {
  return Math.round(t.ordinaria * FACTOR_50);
}
export function valor100(t: Tarifa) {
  return Math.round(t.ordinaria * FACTOR_100);
}

/** Monto en pesos de un registro (null si el trabajador no tiene tarifa). */
export function montoHE(he: Pick<HoraExtra, "horas50" | "horas100">, t: Tarifa | undefined): number | null {
  if (!t) return null;
  return Math.round(he.horas50 * t.ordinaria * FACTOR_50 + he.horas100 * t.ordinaria * FACTOR_100);
}

/** Validación del formulario. Devuelve un mensaje de error o null. */
export function validarHoras(horas50: number, horas100: number): string | null {
  if (!Number.isFinite(horas50) || !Number.isFinite(horas100)) return "Las horas deben ser números.";
  if (horas50 < 0 || horas100 < 0) return "Las horas no pueden ser negativas.";
  if (horas50 + horas100 <= 0) return "Indica al menos media hora.";
  if (horas50 + horas100 > 16) return "No puede haber más de 16 horas extra en un día.";
  if ((horas50 * 2) % 1 !== 0 || (horas100 * 2) % 1 !== 0) return "Usa horas completas o medias horas (ej. 1,5).";
  return null;
}

/** Lee un número escrito con coma o punto decimal ("1,5" → 1.5). Vacío = 0. */
export function leerNumero(valor: unknown): number {
  if (typeof valor === "number") return valor;
  const t = limpiarTexto(valor).replace(/\$/g, "").replace(/\s/g, "");
  if (!t || t === "-") return 0;
  // "3.835" o "3,835" en tarifas = miles; "1,5" en horas = decimal. Se resuelve según el contexto.
  return Number(t.replace(",", "."));
}

/**
 * Convierte un monto a pesos. Un número se conserva con sus decimales (la plantilla guarda
 * valores como 3834,64); un texto como "$ 3.835" o "3,835" se lee como entero.
 */
export function leerPesos(valor: unknown): number {
  if (typeof valor === "number") return Math.round(valor * 100) / 100;
  const t = limpiarTexto(valor).replace(/[$\s]/g, "");
  if (!t) return 0;
  // "3.835", "3,835" o "1.234.567": separadores de miles (grupos de 3 dígitos).
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) return Number(t.replace(/[.,]/g, ""));
  // "3834,64" o "3834.64": decimales.
  if (/^\d+([.,]\d{1,2})?$/.test(t)) return Number(t.replace(",", "."));
  const soloDigitos = t.replace(/[^\d]/g, "");
  return soloDigitos ? Number(soloDigitos) : 0;
}

/** Monto para mostrar en un campo editable: "3834,64" o "3835". */
export function pesosEditable(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ",");
}

const normalNombre = (s: string) =>
  limpiarTexto(s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ");

/**
 * Lee la hoja "VALOR HORA" de la plantilla (Ficha, Nombres, Apellidos, Fecha Ingreso, Ordinaria…)
 * y asocia cada fila a un trabajador por nombre completo.
 */
export function leerTarifasPlantilla(
  celdas: unknown[][],
  trabajadores: { rut: string; nombre: string }[],
): { tarifas: Tarifa[]; sinCoincidencia: { ficha: string; nombre: string }[] } {
  const enc = celdas.findIndex((r) => normalNombre(String(r?.[0] ?? "")) === "FICHA");
  if (enc < 0) throw new Error("No se encontró la hoja VALOR HORA (columna Ficha).");
  const porNombre = new Map(trabajadores.map((t) => [normalNombre(t.nombre), t]));
  const tarifas: Tarifa[] = [];
  const sinCoincidencia: { ficha: string; nombre: string }[] = [];
  for (const r of celdas.slice(enc + 1)) {
    const ficha = limpiarTexto(r?.[0]);
    const nombre = normalNombre(`${limpiarTexto(r?.[1])} ${limpiarTexto(r?.[2])}`);
    const ordinaria = leerPesos(r?.[4]);
    if (!ficha || !nombre.trim() || !ordinaria) continue;
    const t = porNombre.get(nombre);
    if (t) tarifas.push({ rut: t.rut, nombre: t.nombre, ficha, ordinaria });
    else sinCoincidencia.push({ ficha, nombre });
  }
  return { tarifas, sinCoincidencia };
}
