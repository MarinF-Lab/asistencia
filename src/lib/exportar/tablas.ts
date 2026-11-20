/**
 * Arma las tablas que se exportan (Excel y PDF usan exactamente las mismas filas).
 * Módulo puro, sin SheetJS ni jsPDF.
 */
import type { GrupoConsulta, Filtros } from "@/lib/consulta/filtros";
import { ESTADOS_TOTALES, formatearHoras, type FilaTrabajador } from "@/lib/estados/estados";
import { diaCorto, formatearFecha } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import type { Estado, FechaISO } from "@/lib/modelo/tipos";

/** Celda de horas: minutos (para Excel se guarda como tiempo [h]:mm). */
export interface CeldaHoras {
  minutos: number;
}
export type Celda = string | number | CeldaHoras | null;
export const esHoras = (c: Celda): c is CeldaHoras => typeof c === "object" && c !== null;
export const textoCelda = (c: Celda): string =>
  c === null ? "" : esHoras(c) ? formatearHoras(c.minutos) : String(c);

export interface TablaExportable {
  titulo: string;
  subtitulo: string[];
  encabezado: string[];
  /** Segunda línea de encabezado opcional (p. ej. día de la semana en Control). */
  encabezado2?: string[];
  filas: Celda[][];
  /** Estado de cada celda (para colorear en PDF), alineado con `filas`. */
  estados?: (Estado | null)[][];
  /** Índices de filas que son subtotales (se destacan). */
  subtotales?: number[];
  nombreArchivo: string;
}

export function tablaControl(params: {
  filas: FilaTrabajador[];
  fechas: FechaISO[];
  mesTexto: string;
  busqueda: string;
  generado: string;
}): TablaExportable {
  const { filas, fechas } = params;
  const fijas = ["RUT", "Nombre", "Área", "Supervisor"];
  return {
    titulo: `Control de asistencia — ${params.mesTexto}`,
    subtitulo: [
      `Período: ${formatearFecha(fechas[0])} al ${formatearFecha(fechas[fechas.length - 1])}`,
      params.busqueda ? `Búsqueda: "${params.busqueda}"` : "Todos los trabajadores visibles",
      `Generado: ${params.generado}`,
    ],
    encabezado: [...fijas, ...fechas.map((f) => f.slice(8)), ...ESTADOS_TOTALES, "Horas"],
    encabezado2: [...fijas.map(() => ""), ...fechas.map(diaCorto), ...ESTADOS_TOTALES.map(() => ""), ""],
    filas: filas.map(({ trabajador: t, dias, totales, minutosTotales }) => [
      formatearRut(t.rut),
      t.nombre,
      t.area,
      t.supervisor,
      ...dias.map((d) => d.estado),
      ...ESTADOS_TOTALES.map((e) => totales[e]),
      { minutos: minutosTotales },
    ]),
    estados: filas.map(({ dias }) => [null, null, null, null, ...dias.map((d) => d.estado), ...ESTADOS_TOTALES.map(() => null), null]),
    nombreArchivo: `control_${fechas[0].slice(0, 7)}`,
  };
}

/** Texto legible de los filtros aplicados en Consulta. */
export function describirFiltros(f: Filtros, nombres: Map<string, string>): string[] {
  const lista = (titulo: string, xs: string[]) => (xs.length ? `${titulo}: ${xs.join(", ")}` : null);
  return [
    `Período: ${formatearFecha(f.desde)} al ${formatearFecha(f.hasta)}`,
    lista("Supervisor", f.supervisores),
    lista("Área", f.areas),
    lista("Estado", f.estados),
    lista(
      "Trabajador",
      f.ruts.map((r) => nombres.get(r) ?? r),
    ),
  ].filter((x): x is string => !!x);
}

export function tablaConsulta(params: {
  grupos: GrupoConsulta[];
  filtros: Filtros;
  nombres: Map<string, string>;
  generado: string;
}): TablaExportable {
  const filas: Celda[][] = [];
  const estados: (Estado | null)[][] = [];
  const subtotales: number[] = [];
  const hh = (h: string | null) => (h ? h.slice(0, 5) : "");
  for (const g of params.grupos) {
    for (const f of g.filas) {
      filas.push([
        f.nombre,
        formatearRut(f.rut),
        formatearFecha(f.fecha),
        f.dia,
        f.estado,
        f.justificacion,
        f.observacion,
        hh(f.entrada),
        f.salida ? hh(f.salida) + (f.fechaSalida && f.fechaSalida > f.fecha ? " +1" : "") : "",
        f.minutos === null ? null : { minutos: f.minutos },
      ]);
      estados.push([null, null, null, null, f.estado, null, null, null, null, null]);
    }
    subtotales.push(filas.length);
    filas.push([`Subtotal ${g.trabajador.nombre}`, null, null, null, null, null, null, null, null, { minutos: g.minutos }]);
    estados.push(Array(10).fill(null));
  }
  return {
    titulo: "Consulta de asistencia",
    subtitulo: [...describirFiltros(params.filtros, params.nombres), `Generado: ${params.generado}`],
    encabezado: ["Nombre", "RUT", "Fecha", "Día", "Estado", "Justificación", "Observación", "Entrada", "Salida", "Horas"],
    filas,
    estados,
    subtotales,
    nombreArchivo: `consulta_${params.filtros.desde}_${params.filtros.hasta}`,
  };
}
