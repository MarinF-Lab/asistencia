/**
 * Cálculo del estado de asistencia por trabajador y día. Módulo puro (sin Firebase).
 *
 * Orden de evaluación:
 *  1. Presente      — hay entrada Y salida (si hay varias marcas y alguna está completa, cuenta).
 *  2. En turno      — entrada sin salida y la fecha es HOY.
 *  3. Falta salida  — entrada sin salida en un día anterior a hoy.
 *  4. Falta entrada — salida sin entrada.
 *  5. Libre         — sin marcación y es sábado, domingo o feriado.
 *  6. Ausente       — sin marcación en día hábil.
 *  7. Justificado   — si era Ausente / Falta entrada / Falta salida y hay justificación vigente.
 * Días hábiles sin marcación antes del ingreso o después de la baja, y los días futuros,
 * quedan sin estado (null): nunca se marcan como Ausente.
 */
import { esFinDeSemana, rangoFechas, sumarDias } from "@/lib/modelo/fechas";
import type { Estado, FechaISO, Hora } from "@/lib/modelo/tipos";

export interface TrabajadorEstado {
  rut: string;
  nombre: string;
  area: string;
  supervisor: string;
  fechaIngreso: FechaISO;
  fechaBaja: FechaISO | null;
  activo: boolean;
  ultimaMarcacion: FechaISO;
}

export interface MarcacionEstado {
  id?: string;
  rut: string;
  fecha: FechaISO;
  horaEntrada: Hora | null;
  fechaSalida: FechaISO | null;
  horaSalida: Hora | null;
}

export interface JustificacionEstado {
  id?: string;
  rut: string;
  desde: FechaISO;
  hasta: FechaISO;
  tipo: string;
  observacion: string;
}

export interface DiaTrabajador {
  fecha: FechaISO;
  estado: Estado | null;
  entrada: Hora | null;
  salida: Hora | null;
  fechaSalida: FechaISO | null;
  /** Minutos trabajados (solo si hay entrada y salida). */
  minutos: number | null;
  /** Estado antes de aplicar la justificación (para mostrar "Ausente → Justificado"). */
  estadoOriginal: Estado | null;
  justificacion: JustificacionEstado | null;
  marcas: MarcacionEstado[];
  feriado: string | null;
}

export const ESTADOS_TOTALES = ["Presente", "Falta entrada", "Falta salida", "Ausente", "Justificado"] as const;
export type EstadoTotal = (typeof ESTADOS_TOTALES)[number];

/**
 * Columnas de totales de Control (pantalla y Excel/PDF): presentes, medias (días con solo una
 * de las dos marcas: falta entrada o falta salida) y ausentes. Los justificados no se muestran.
 */
export const COLUMNAS_TOTALES = [
  { titulo: "Presentes", codigo: "P", ayuda: "Días presentes", estados: ["Presente"] },
  { titulo: "Medias", codigo: "M", ayuda: "Días con falta de entrada o de salida", estados: ["Falta entrada", "Falta salida"] },
  { titulo: "Ausentes", codigo: "A", ayuda: "Días ausentes", estados: ["Ausente"] },
] as const satisfies readonly { titulo: string; codigo: string; ayuda: string; estados: readonly EstadoTotal[] }[];

export function totalColumna(
  totales: Record<EstadoTotal, number>,
  columna: (typeof COLUMNAS_TOTALES)[number],
): number {
  return columna.estados.reduce((s, e) => s + totales[e], 0);
}

export interface FilaTrabajador {
  trabajador: TrabajadorEstado;
  dias: DiaTrabajador[];
  totales: Record<EstadoTotal, number>;
  minutosTotales: number;
}

const aSegundos = (h: Hora) => {
  const [hh, mm, ss] = h.split(":").map(Number);
  return hh * 3600 + mm * 60 + (ss || 0);
};

function diasEntre(a: FechaISO, b: FechaISO): number {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/**
 * Minutos entre entrada y salida. Usa la fecha de salida; si no la hay y la salida es menor
 * que la entrada, se asume turno nocturno (+24 h).
 */
export function minutosTrabajados(
  fecha: FechaISO,
  entrada: Hora,
  fechaSalida: FechaISO | null,
  salida: Hora,
): number {
  let seg = aSegundos(salida) - aSegundos(entrada);
  if (fechaSalida) seg += diasEntre(fecha, fechaSalida) * 86400;
  else if (seg < 0) seg += 86400;
  return Math.max(0, Math.round(seg / 60));
}

/** "9:32" a partir de minutos. */
export function formatearHoras(minutos: number | null): string {
  if (minutos === null) return "";
  return `${Math.floor(minutos / 60)}:${String(minutos % 60).padStart(2, "0")}`;
}

/** Une varias marcas del mismo día: primera entrada y última salida. */
function combinar(marcas: MarcacionEstado[]) {
  const conEntrada = marcas.filter((m) => m.horaEntrada).sort((a, b) => a.horaEntrada!.localeCompare(b.horaEntrada!));
  const conSalida = marcas
    .filter((m) => m.horaSalida)
    .sort((a, b) =>
      `${a.fechaSalida ?? a.fecha} ${a.horaSalida}`.localeCompare(`${b.fechaSalida ?? b.fecha} ${b.horaSalida}`),
    );
  const ultima = conSalida[conSalida.length - 1];
  return {
    entrada: conEntrada[0]?.horaEntrada ?? null,
    salida: ultima?.horaSalida ?? null,
    fechaSalida: ultima ? (ultima.fechaSalida ?? ultima.fecha) : null,
    algunaCompleta: marcas.some((m) => m.horaEntrada && m.horaSalida),
  };
}

const JUSTIFICABLES: Estado[] = ["Ausente", "Falta entrada", "Falta salida"];

export function estadoDelDia(params: {
  fecha: FechaISO;
  hoy: FechaISO;
  marcas: MarcacionEstado[];
  feriado: string | null;
  justificaciones: JustificacionEstado[];
  /** Primer y último día en que el trabajador debe tener asistencia (null = sin límite). */
  inicioLaboral: FechaISO;
  finLaboral: FechaISO | null;
}): DiaTrabajador {
  const { fecha, hoy, marcas, feriado } = params;
  const c = combinar(marcas);
  let estado: Estado | null;

  if (marcas.length) {
    if (c.algunaCompleta || (c.entrada && c.salida)) estado = "Presente";
    else if (c.entrada) estado = fecha === hoy ? "En turno" : "Falta salida";
    else estado = "Falta entrada";
  } else if (fecha > hoy) {
    estado = null;
  } else if (esFinDeSemana(fecha) || feriado) {
    estado = "Libre";
  } else if (fecha < params.inicioLaboral || (params.finLaboral && fecha > params.finLaboral)) {
    // Antes del ingreso o después de la baja nunca se marca Ausente.
    estado = null;
  } else {
    estado = "Ausente";
  }

  const estadoOriginal = estado;
  let justificacion: JustificacionEstado | null = null;
  if (estado && JUSTIFICABLES.includes(estado)) {
    justificacion = params.justificaciones.find((j) => j.desde <= fecha && fecha <= j.hasta) ?? null;
    if (justificacion) estado = "Justificado";
  }

  const minutos =
    c.entrada && c.salida ? minutosTrabajados(fecha, c.entrada, c.fechaSalida, c.salida) : null;

  return {
    fecha,
    estado,
    estadoOriginal,
    entrada: c.entrada,
    salida: c.salida,
    fechaSalida: c.fechaSalida,
    minutos,
    justificacion,
    marcas,
    feriado,
  };
}

/** Calcula la grilla completa del período para todos los trabajadores. */
export function calcularPeriodo(params: {
  desde: FechaISO;
  hasta: FechaISO;
  hoy: FechaISO;
  trabajadores: TrabajadorEstado[];
  marcaciones: MarcacionEstado[];
  justificaciones: JustificacionEstado[];
  feriados: Map<FechaISO, string>;
}): FilaTrabajador[] {
  const fechas = rangoFechas(params.desde, params.hasta);
  const marcasPor = new Map<string, MarcacionEstado[]>();
  for (const m of params.marcaciones) {
    const k = `${m.rut}|${m.fecha}`;
    marcasPor.set(k, [...(marcasPor.get(k) ?? []), m]);
  }
  const justPor = new Map<string, JustificacionEstado[]>();
  for (const j of params.justificaciones) justPor.set(j.rut, [...(justPor.get(j.rut) ?? []), j]);
  const conMarcas = new Set(params.marcaciones.map((m) => m.rut));

  const filas: FilaTrabajador[] = [];
  for (const t of params.trabajadores) {
    const finLaboral = t.fechaBaja ? sumarDias(t.fechaBaja, -1) : t.activo ? null : t.ultimaMarcacion;
    // No mostrar a quien no trabajaba en ningún día del período y no tiene marcas en él.
    const fueraDelPeriodo = t.fechaIngreso > params.hasta || (finLaboral !== null && finLaboral < params.desde);
    if (fueraDelPeriodo && !conMarcas.has(t.rut)) continue;

    const dias = fechas.map((fecha) =>
      estadoDelDia({
        fecha,
        hoy: params.hoy,
        marcas: marcasPor.get(`${t.rut}|${fecha}`) ?? [],
        feriado: params.feriados.get(fecha) ?? null,
        justificaciones: justPor.get(t.rut) ?? [],
        inicioLaboral: t.fechaIngreso,
        finLaboral,
      }),
    );
    const totales = Object.fromEntries(ESTADOS_TOTALES.map((e) => [e, 0])) as Record<EstadoTotal, number>;
    let minutosTotales = 0;
    for (const d of dias) {
      if (d.estado && d.estado in totales) totales[d.estado as EstadoTotal]++;
      minutosTotales += d.minutos ?? 0;
    }
    filas.push({ trabajador: t, dias, totales, minutosTotales });
  }
  return filas.sort((a, b) => a.trabajador.nombre.localeCompare(b.trabajador.nombre, "es"));
}
