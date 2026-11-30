/**
 * Horario semanal de cada trabajador y sugerencias de horas extras. Módulo puro (sin Firebase).
 *
 * Regla principal: LO ANOTADO MANDA. Las horas registradas (plantilla o a mano) valen aunque no
 * haya marcación ese día o esté incompleta. El horario solo sirve para sugerir horas en días
 * SIN nada anotado, y cada sugerencia la confirma una persona.
 */
import { minutosTrabajados } from "@/lib/estados/estados";
import { diaSemana } from "@/lib/modelo/fechas";
import type { FechaISO, Hora } from "@/lib/modelo/tipos";
import { recargoSugerido, type ConfigHorasExtras } from "./modelo";

/** Turno de un día, con horas "HH:mm". Si la salida es menor que la entrada, termina al día siguiente. */
export interface TurnoDia {
  entrada: string;
  salida: string;
}

/** 7 posiciones: 0 = domingo … 6 = sábado. null = día libre. */
export type HorarioSemanal = (TurnoDia | null)[];

/** Orden para mostrar: lunes → domingo. */
export const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];
const CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

const MAX_MINUTOS_DIA = 16 * 60;
const ES_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

const aMinutos = (h: string) => {
  const [hh, mm] = h.split(":").map(Number);
  return hh * 60 + mm;
};

export function duracionTurno(t: TurnoDia): number {
  const d = aMinutos(t.salida) - aMinutos(t.entrada);
  return d > 0 ? d : d + 1440;
}

/** Devuelve un mensaje de error o null. */
export function validarHorario(h: HorarioSemanal): string | null {
  if (h.length !== 7) return "El horario debe tener los 7 días de la semana.";
  if (h.every((t) => !t)) return "Indica el horario de al menos un día.";
  for (const d of ORDEN_DIAS) {
    const t = h[d];
    if (!t) continue;
    if (!ES_HORA.test(t.entrada) || !ES_HORA.test(t.salida)) return `${CORTO[d]}: completa la entrada y la salida.`;
    if (t.entrada === t.salida) return `${CORTO[d]}: la entrada y la salida no pueden ser iguales.`;
    if (duracionTurno(t) > MAX_MINUTOS_DIA) return `${CORTO[d]}: el turno no puede durar más de 16 horas.`;
  }
  return null;
}

/** Lee el horario guardado en Firestore; null si no existe o no es válido. */
export function leerHorario(valor: unknown): HorarioSemanal | null {
  if (!Array.isArray(valor)) return null;
  const h: HorarioSemanal = valor.map((t) => (t ? { entrada: String(t.entrada), salida: String(t.salida) } : null));
  return validarHorario(h) ? null : h;
}

/** "Lun–Mar 08:00–17:30 · Mié–Vie 08:00–16:30 · Sáb–Dom libre" */
export function textoHorario(h: HorarioSemanal): string {
  const grupos: { desde: number; hasta: number; texto: string }[] = [];
  for (const d of ORDEN_DIAS) {
    const t = h[d];
    const texto = t ? `${t.entrada}–${t.salida}` : "libre";
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.texto === texto) ultimo.hasta = d;
    else grupos.push({ desde: d, hasta: d, texto });
  }
  return grupos.map((g) => `${CORTO[g.desde]}${g.hasta !== g.desde ? `–${CORTO[g.hasta]}` : ""} ${g.texto}`).join(" · ");
}

/** Lee el turno que viene en la asistencia ("08:00-16:30"). */
export function leerTurno(texto: string | null | undefined): TurnoDia | null {
  const m = /^\s*(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})\s*$/.exec(texto ?? "");
  if (!m) return null;
  const t = { entrada: m[1].padStart(5, "0"), salida: m[2].padStart(5, "0") };
  return ES_HORA.test(t.entrada) && ES_HORA.test(t.salida) && t.entrada !== t.salida ? t : null;
}

export interface PropuestaHorario {
  horario: HorarioSemanal;
  /** Días de lunes a viernes sin ningún turno en las marcaciones: hay que revisarlos a mano. */
  faltan: number[];
}

/**
 * Propone el horario de un trabajador con el turno más repetido en cada día de la semana
 * (si hay empate, el más reciente). Un día sin turnos queda libre.
 */
export function proponerHorario(marcas: { fecha: FechaISO; turno: string | null }[]): PropuestaHorario | null {
  const horario: HorarioSemanal = Array(7).fill(null);
  for (let d = 0; d < 7; d++) {
    const cuenta = new Map<string, { n: number; ultima: FechaISO; turno: TurnoDia }>();
    for (const m of marcas) {
      const turno = diaSemana(m.fecha) === d ? leerTurno(m.turno) : null;
      if (!turno) continue;
      const k = `${turno.entrada}-${turno.salida}`;
      const c = cuenta.get(k);
      if (!c) cuenta.set(k, { n: 1, ultima: m.fecha, turno });
      else {
        c.n++;
        if (m.fecha > c.ultima) c.ultima = m.fecha;
      }
    }
    const mejor = [...cuenta.values()].sort((a, b) => b.n - a.n || b.ultima.localeCompare(a.ultima))[0];
    if (mejor) horario[d] = mejor.turno;
  }
  if (validarHorario(horario)) return null;
  return { horario, faltan: [1, 2, 3, 4, 5].filter((d) => !horario[d]) };
}

// ---------------- Sugerencias ----------------

export interface TrabajadorHorario {
  rut: string;
  nombre: string;
  supervisor: string;
  area: string;
  activo: boolean;
  horario: HorarioSemanal | null;
}

export interface MarcaTurno {
  rut: string;
  fecha: FechaISO;
  horaEntrada: Hora | null;
  fechaSalida: FechaISO | null;
  horaSalida: Hora | null;
  turno: string | null;
}

export interface SugerenciaHE {
  rut: string;
  nombre: string;
  fecha: FechaISO;
  /** Primera entrada y última salida del día, "HH:mm". */
  entrada: string;
  salida: string;
  /** Turno esperado; null si era día libre o feriado. */
  turno: TurnoDia | null;
  motivo: "turno" | "libre" | "feriado";
  trabajados: number;
  horas: number;
  recargo: 50 | 100;
}

export const claveDia = (x: { rut: string; fecha: FechaISO }) => `${x.rut}|${x.fecha}`;

/** ID fijo: una sugerencia se puede guardar una sola vez por trabajador y día. */
export const idSugerencia = (x: { rut: string; fecha: FechaISO }) => `sug_${x.rut}_${x.fecha}`;

/**
 * Horas sugeridas = tiempo marcado − duración del turno, redondeado hacia abajo a medias horas.
 * Así, llegar antes y salir antes no suma. En días libres y feriados cuenta todo lo marcado.
 *
 * No sugiere nada si el día ya tiene horas anotadas, si falta una marca, si el trabajador no
 * tiene horario o si la jornada supera las 16 horas (marca dudosa).
 */
export function sugerirHE(params: {
  trabajadores: TrabajadorHorario[];
  marcas: MarcaTurno[];
  anotadas: { rut: string; fecha: FechaISO }[];
  feriados: Map<FechaISO, string>;
  config: ConfigHorasExtras;
}): SugerenciaHE[] {
  const conHorario = new Map(params.trabajadores.filter((t) => t.horario).map((t) => [t.rut, t]));
  const anotados = new Set(params.anotadas.map(claveDia));
  const porDia = new Map<string, MarcaTurno[]>();
  for (const m of params.marcas) {
    const k = claveDia(m);
    porDia.set(k, [...(porDia.get(k) ?? []), m]);
  }

  const sugerencias: SugerenciaHE[] = [];
  for (const [clave, marcas] of porDia) {
    const { rut, fecha } = marcas[0];
    const t = conHorario.get(rut);
    if (!t?.horario || anotados.has(clave)) continue;
    if (marcas.some((m) => !m.horaEntrada || !m.horaSalida)) continue;

    // Tramos del día en minutos; si se cruzan, el tiempo común se cuenta una sola vez.
    const tramos = marcas
      .map((m) => {
        const inicio = aMinutos(m.horaEntrada!);
        return { inicio, fin: inicio + minutosTrabajados(fecha, m.horaEntrada!, m.fechaSalida, m.horaSalida!), m };
      })
      .sort((a, b) => a.inicio - b.inicio);
    let trabajados = 0;
    let cubierto = -Infinity;
    let ultimo = tramos[0];
    for (const x of tramos) {
      trabajados += Math.max(0, x.fin - Math.max(x.inicio, cubierto));
      cubierto = Math.max(cubierto, x.fin);
      if (x.fin >= ultimo.fin) ultimo = x;
    }
    if (trabajados > MAX_MINUTOS_DIA) continue;

    const turnoSemana = t.horario[diaSemana(fecha)];
    const motivo = params.feriados.has(fecha) ? "feriado" : turnoSemana ? "turno" : "libre";
    const turno = motivo === "turno" ? turnoSemana : null;
    const horas = Math.floor((trabajados - (turno ? duracionTurno(turno) : 0)) / 30) / 2;
    if (horas < 0.5) continue;

    sugerencias.push({
      rut,
      nombre: t.nombre,
      fecha,
      entrada: tramos[0].m.horaEntrada!.slice(0, 5),
      salida: ultimo.m.horaSalida!.slice(0, 5),
      turno,
      motivo,
      trabajados,
      horas,
      recargo: recargoSugerido(fecha, params.feriados, params.config),
    });
  }
  return sugerencias.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.nombre.localeCompare(b.nombre, "es"));
}
