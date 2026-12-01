/**
 * Horas extras: tipos y cálculos puros (sin Firebase).
 *
 * - Cada registro es un trabajador en un día, con horas al 50% y/o al 100%.
 * - El recargo sugerido es 100% en los días configurados (por defecto domingos) y en feriados;
 *   el resto 50%. Quien registra puede cambiarlo.
 * - Tarifas por trabajador: valor de la hora al 50% y al 100%, tal como vienen en las columnas
 *   F y G de la hoja VALOR HORA. La hora ordinaria no se usa para calcular.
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
  /** Valor en pesos de la hora extra al 50% (columna F de VALOR HORA). */
  valor50: number;
  /** Valor en pesos de la hora extra al 100% (columna G de VALOR HORA). */
  valor100: number;
}

/**
 * Lo que se guarda en la base de datos. `ordinaria` es solo de referencia: la exigen las reglas
 * de Firestore y es lo único que tienen las tarifas guardadas antes de usar las columnas F y G.
 */
export type TarifaGuardada = Omit<Tarifa, "valor50" | "valor100"> & {
  ordinaria: number;
  valor50?: number;
  valor100?: number;
};

/** configuracion/horasExtras */
export interface ConfigHorasExtras {
  /** Días de la semana con recargo 100% (0 = domingo … 6 = sábado). */
  dias100: number[];
  /** Si los feriados van al 100%. */
  feriados100: boolean;
}

export const CONFIG_HE_DEFECTO: ConfigHorasExtras = { dias100: [0], feriados100: true };
export const NOMBRES_DIA = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

const FACTOR_50 = 1.5;
const FACTOR_100 = 2;
const centavos = (n: number) => Math.round(n * 100) / 100;

/** Lee una tarifa guardada. Las antiguas solo traen la ordinaria: ahí 50% = × 1,5 y 100% = × 2. */
export function leerTarifa(g: TarifaGuardada): Tarifa {
  return {
    rut: g.rut,
    nombre: g.nombre,
    ficha: g.ficha,
    valor50: g.valor50 ?? centavos(g.ordinaria * FACTOR_50),
    valor100: g.valor100 ?? centavos(g.ordinaria * FACTOR_100),
  };
}

export function tarifaParaGuardar(t: Tarifa): TarifaGuardada & Tarifa {
  return { rut: t.rut, nombre: t.nombre, ficha: t.ficha, valor50: t.valor50, valor100: t.valor100, ordinaria: centavos(t.valor50 / FACTOR_50) };
}

/** Valores de una fila de BASE. Si trae solo uno de los dos, el otro se calcula a partir de ese. */
export function completarValores(v50: number | null, v100: number | null): { valor50: number; valor100: number } | null {
  const a = v50 ?? (v100 === null ? null : (v100 / FACTOR_100) * FACTOR_50);
  const b = v100 ?? (v50 === null ? null : (v50 / FACTOR_50) * FACTOR_100);
  return a === null || b === null ? null : { valor50: centavos(a), valor100: centavos(b) };
}

/** Validación de una tarifa. Devuelve un mensaje de error o null. */
export function validarTarifa(valor50: number, valor100: number): string | null {
  if (!(valor50 > 0) || !(valor100 > 0)) return "Indica el valor de la hora al 50% y al 100%.";
  if (valor100 < valor50) return "El valor al 100% no puede ser menor que el valor al 50%.";
  return null;
}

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

/** Monto en pesos: horas × valor 50% + horas × valor 100% (null si el trabajador no tiene tarifa). */
export function montoHE(he: Pick<HoraExtra, "horas50" | "horas100">, t: Tarifa | undefined): number | null {
  if (!t) return null;
  return Math.round(he.horas50 * t.valor50 + he.horas100 * t.valor100);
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
 * Lee la hoja "VALOR HORA" de la plantilla (Ficha, Nombres, Apellidos, Fecha Ingreso, Ordinaria,
 * HHEE 50%, HHEE 100%) y asocia cada fila a un trabajador por nombre completo. Toma los valores de
 * las columnas F (50%) y G (100%); si no son válidos, la fila queda en `sinValor`.
 */
export function leerTarifasPlantilla(
  celdas: unknown[][],
  trabajadores: { rut: string; nombre: string }[],
): {
  tarifas: Tarifa[];
  sinCoincidencia: { ficha: string; nombre: string }[];
  sinValor: { ficha: string; nombre: string }[];
} {
  const enc = celdas.findIndex((r) => normalNombre(String(r?.[0] ?? "")) === "FICHA");
  if (enc < 0) throw new Error("No se encontró la hoja VALOR HORA (columna Ficha).");
  const porNombre = new Map(trabajadores.map((t) => [normalNombre(t.nombre), t]));
  const tarifas: Tarifa[] = [];
  const sinCoincidencia: { ficha: string; nombre: string }[] = [];
  const sinValor: { ficha: string; nombre: string }[] = [];
  for (const r of celdas.slice(enc + 1)) {
    const ficha = limpiarTexto(r?.[0]);
    const nombre = normalNombre(`${limpiarTexto(r?.[1])} ${limpiarTexto(r?.[2])}`);
    if (!ficha || !nombre.trim()) continue;
    const valor50 = leerPesos(r?.[5]);
    const valor100 = leerPesos(r?.[6]);
    const t = porNombre.get(nombre);
    if (!t) sinCoincidencia.push({ ficha, nombre });
    else if (validarTarifa(valor50, valor100)) sinValor.push({ ficha, nombre });
    else tarifas.push({ rut: t.rut, nombre: t.nombre, ficha, valor50, valor100 });
  }
  return { tarifas, sinCoincidencia, sinValor };
}

export interface CambioFicha {
  rut: string;
  nombre: string;
  antes: string;
  despues: string;
}

/**
 * Compara las tarifas de VALOR HORA con las guardadas, para importarlas junto con las horas extras:
 * - `nuevas`: trabajadores sin tarifa guardada.
 * - `fichas`: cambia solo la ficha. El valor guardado nunca se modifica aquí, porque también
 *   cambiaría los montos de meses anteriores; si es distinto, queda en `valoresDistintos`.
 * - `dudosas`: no se tocan. La persona aparece con fichas distintas o comparte ficha con otra.
 * - `vigentes`: las guardadas con estos cambios, para reconocer a cada persona en la hoja BASE.
 */
export function planTarifas(archivo: Tarifa[], guardadas: Map<string, Tarifa>) {
  const agrupar = (clave: (t: Tarifa) => string, valor: (t: Tarifa) => string) => {
    const m = new Map<string, Set<string>>();
    for (const t of archivo) m.set(clave(t), (m.get(clave(t)) ?? new Set()).add(valor(t)));
    return m;
  };
  const fichasDe = agrupar((t) => t.rut, (t) => t.ficha);
  const personasCon = agrupar((t) => t.ficha, (t) => t.rut);

  const nuevas: Tarifa[] = [];
  const fichas: CambioFicha[] = [];
  const valoresDistintos: { guardada: Tarifa; archivo: Tarifa }[] = [];
  const dudosas: Tarifa[] = [];
  const vigentes = new Map(guardadas);
  for (const t of new Map(archivo.map((x) => [x.rut, x])).values()) {
    const g = guardadas.get(t.rut);
    if (g && (Math.abs(g.valor50 - t.valor50) > 0.01 || Math.abs(g.valor100 - t.valor100) > 0.01))
      valoresDistintos.push({ guardada: g, archivo: t });
    if (g?.ficha.trim() === t.ficha) continue;
    if (fichasDe.get(t.rut)!.size > 1 || [...fichasDe.get(t.rut)!].some((f) => personasCon.get(f)!.size > 1)) {
      dudosas.push(t);
      continue;
    }
    if (g) fichas.push({ rut: t.rut, nombre: t.nombre, antes: g.ficha.trim(), despues: t.ficha });
    else nuevas.push(t);
    vigentes.set(t.rut, g ? { ...g, ficha: t.ficha } : t);
  }
  return { nuevas, fichas, valoresDistintos, dudosas, vigentes };
}
