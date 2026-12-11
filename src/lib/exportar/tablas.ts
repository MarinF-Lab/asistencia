/**
 * Arma las tablas que se exportan (Excel y PDF usan exactamente las mismas filas).
 * Módulo puro, sin SheetJS ni jsPDF.
 */
import { describirIngreso, type GrupoConsulta, type Filtros } from "@/lib/consulta/filtros";
import { ESTADOS_TOTALES, formatearHoras, type FilaTrabajador } from "@/lib/estados/estados";
import { diaCorto, formatearFecha } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import type { Estado, FechaISO } from "@/lib/modelo/tipos";

/** Celda de horas: minutos (para Excel se guarda como tiempo [h]:mm). */
export interface CeldaHoras {
  minutos: number;
}
/** Monto en pesos (en Excel queda como número con formato de moneda). */
export interface CeldaPesos {
  pesos: number;
}
export type Celda = string | number | CeldaHoras | CeldaPesos | null;
export const esHoras = (c: Celda): c is CeldaHoras => typeof c === "object" && c !== null && "minutos" in c;
export const esPesos = (c: Celda): c is CeldaPesos => typeof c === "object" && c !== null && "pesos" in c;
export const textoCelda = (c: Celda): string => {
  if (c === null) return "";
  if (esHoras(c)) return formatearHoras(c.minutos);
  if (esPesos(c)) return `$ ${Math.round(c.pesos).toLocaleString("es-CL")}`;
  // Coma decimal y sin separador de miles: 10,5 (horas), 1142 (ficha).
  return typeof c === "number" ? c.toLocaleString("es-CL", { maximumFractionDigits: 2, useGrouping: false }) : c;
};

/** Cómo se dibuja el PDF: matriz de estados (Control), lista, o matriz de horas por día. */
export type ModoPdf = "matriz" | "lista" | "dias";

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
  /** Cantidad de columnas fijas a la izquierda (RUT, Nombre…) antes de los días, en Control. */
  columnasFijas?: number;
  /** Índices de columnas con números (se alinean a la derecha). */
  numericas?: number[];
  /** Ancho en mm de algunas columnas en el PDF de lista (por índice). */
  anchosPdf?: Record<number, number>;
  /** Nombre de la hoja en Excel (por defecto, Control o Consulta). */
  nombreHoja?: string;
  nombreArchivo: string;
}

export interface OpcionesControl {
  /** Subperíodo dentro del mes (por defecto, el mes completo). */
  desde?: FechaISO;
  hasta?: FechaISO;
  mostrarRut?: boolean;
  mostrarAreaSupervisor?: boolean;
}

export function tablaControl(
  params: {
    filas: FilaTrabajador[];
    fechas: FechaISO[];
    mesTexto: string;
    busqueda: string;
    /** Otros filtros aplicados en pantalla (personal elegido, ingreso), ya en texto. */
    filtrosTexto?: string[];
    generado: string;
  } & OpcionesControl,
): TablaExportable {
  const desde = params.desde ?? params.fechas[0];
  const hasta = params.hasta ?? params.fechas[params.fechas.length - 1];
  const fechas = params.fechas.filter((f) => f >= desde && f <= hasta);
  const conRut = params.mostrarRut ?? true;
  const conAreaSup = params.mostrarAreaSupervisor ?? true;
  const esMesCompleto = fechas.length === params.fechas.length;

  const fijas = [...(conRut ? ["RUT"] : []), "Nombre", ...(conAreaSup ? ["Área", "Supervisor"] : [])];
  const filas: Celda[][] = [];
  const estados: (Estado | null)[][] = [];

  for (const { trabajador: t, dias } of params.filas) {
    const enRango = dias.filter((d) => d.fecha >= desde && d.fecha <= hasta);
    // Quien no tiene ningún estado en el período elegido no aparece.
    if (!enRango.some((d) => d.estado)) continue;
    const totales = Object.fromEntries(ESTADOS_TOTALES.map((e) => [e, 0])) as Record<(typeof ESTADOS_TOTALES)[number], number>;
    let minutos = 0;
    for (const d of enRango) {
      if (d.estado && d.estado in totales) totales[d.estado as (typeof ESTADOS_TOTALES)[number]]++;
      minutos += d.minutos ?? 0;
    }
    const datosFijos = [...(conRut ? [formatearRut(t.rut)] : []), t.nombre, ...(conAreaSup ? [t.area, t.supervisor] : [])];
    filas.push([...datosFijos, ...enRango.map((d) => d.estado), ...ESTADOS_TOTALES.map((e) => totales[e]), { minutos }]);
    estados.push([...datosFijos.map(() => null), ...enRango.map((d) => d.estado), ...ESTADOS_TOTALES.map(() => null), null]);
  }

  return {
    titulo: `Control de asistencia — ${params.mesTexto}`,
    subtitulo: [
      `Período: ${formatearFecha(desde)} al ${formatearFecha(hasta)}`,
      ...(params.busqueda || params.filtrosTexto?.length
        ? [...(params.busqueda ? [`Búsqueda: "${params.busqueda}"`] : []), ...(params.filtrosTexto ?? [])]
        : ["Todos los trabajadores visibles"]),
      `Generado: ${params.generado}`,
    ],
    encabezado: [...fijas, ...fechas.map((f) => f.slice(8)), ...ESTADOS_TOTALES, "Horas"],
    encabezado2: [...fijas.map(() => ""), ...fechas.map(diaCorto), ...ESTADOS_TOTALES.map(() => ""), ""],
    filas,
    estados,
    columnasFijas: fijas.length,
    nombreArchivo: esMesCompleto ? `control_${desde.slice(0, 7)}` : `control_${desde}_${hasta}`,
  };
}

/** Semanas (lunes a domingo) que tocan un mes, recortadas a los días del mes. */
export function semanasDelMes(fechas: FechaISO[]): { desde: FechaISO; hasta: FechaISO }[] {
  const semanas: { desde: FechaISO; hasta: FechaISO }[] = [];
  for (const f of fechas) {
    const ultima = semanas[semanas.length - 1];
    if (!ultima || diaCorto(f) === "Lun") semanas.push({ desde: f, hasta: f });
    else ultima.hasta = f;
  }
  return semanas;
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
    describirIngreso(f.ingresoDesde, f.ingresoHasta),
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
