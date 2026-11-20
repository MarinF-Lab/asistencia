import { limpiarTexto } from "./texto";
import type { FechaISO, Hora } from "./tipos";

export const ZONA_HORARIA = "America/Santiago";

const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;

/** Fecha de hoy en Chile como "AAAA-MM-DD". */
export function hoyISO(ahora: Date = new Date()): FechaISO {
  // en-CA formatea como AAAA-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
}

function esFechaReal(a: number, m: number, d: number): boolean {
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
}

function iso(a: number, m: number, d: number): FechaISO {
  return `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Convierte una fecha importada a "AAAA-MM-DD". Acepta:
 * - texto "dd/mm/aaaa" (también con "-" o "." como separador),
 * - texto ya en "AAAA-MM-DD",
 * - número de serie de Excel,
 * - objeto Date.
 * Devuelve null si está vacía, es "-" o no es una fecha válida.
 */
export function parsearFecha(valor: unknown): FechaISO | null {
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return null;
    return iso(valor.getFullYear(), valor.getMonth() + 1, valor.getDate());
  }
  if (typeof valor === "number" && isFinite(valor)) {
    // Serie de Excel: días desde 1899-12-30
    const ms = Math.round((Math.floor(valor) - 25569) * 86400000);
    const f = new Date(ms);
    return iso(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate());
  }
  const t = limpiarTexto(valor);
  if (!t || t === "-") return null;
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:\s.*)?$/.exec(t);
  if (m) {
    const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return esFechaReal(a, mes, d) ? iso(a, mes, d) : null;
  }
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) {
    const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return esFechaReal(a, mes, d) ? iso(a, mes, d) : null;
  }
  return null;
}

/**
 * Convierte una hora importada a "HH:mm:ss". Acepta "hh:mm:ss", "h:mm",
 * fracción de día de Excel (0.5 = 12:00:00) o Date. Devuelve null si está vacía o es "-".
 */
export function parsearHora(valor: unknown): Hora | null {
  const fmt = (h: number, mi: number, s: number) =>
    `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return null;
    return fmt(valor.getHours(), valor.getMinutes(), valor.getSeconds());
  }
  if (typeof valor === "number" && isFinite(valor)) {
    const total = Math.round((((valor % 1) + 1) % 1) * 86400) % 86400;
    return fmt(Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60);
  }
  const t = limpiarTexto(valor);
  if (!t || t === "-") return null;
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(t);
  if (!m) return null;
  const [h, mi, s] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  if (h > 23 || mi > 59 || s > 59) return null;
  return fmt(h, mi, s);
}

/** "AAAA-MM-DD" → "dd/mm/aaaa" */
export function formatearFecha(fecha: FechaISO | null | undefined): string {
  if (!fecha) return "";
  const [a, m, d] = fecha.split("-");
  return `${d}/${m}/${a}`;
}

/** Día de la semana: 0 = domingo … 6 = sábado (independiente de la zona horaria). */
export function diaSemana(fecha: FechaISO): number {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

export function diaCorto(fecha: FechaISO): string {
  return DIAS_CORTOS[diaSemana(fecha)];
}

export function esFinDeSemana(fecha: FechaISO): boolean {
  const d = diaSemana(fecha);
  return d === 0 || d === 6;
}

/** Suma (o resta) días a una fecha "AAAA-MM-DD". */
export function sumarDias(fecha: FechaISO, dias: number): FechaISO {
  const [a, m, d] = fecha.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + dias));
  return iso(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate());
}

/** Lista de fechas desde `desde` hasta `hasta`, ambas incluidas. */
export function rangoFechas(desde: FechaISO, hasta: FechaISO): FechaISO[] {
  const out: FechaISO[] = [];
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) out.push(f);
  return out;
}
