/**
 * Interpreta las filas del archivo del control de acceso (ya leídas como matriz de celdas).
 * Módulo puro: no depende de SheetJS ni de Firebase, para poder probarlo.
 *
 * Formato esperado (17 columnas, dos filas de encabezado):
 *  0 Código | 1 RUT | 2 Nombre | 3 Primer Apellido | 4 Segundo Apellido | 5 Especialidad |
 *  6 Área | 7 Contrato | 8 Supervisor | 9 Turno | 10 Entrada-Fecha | 11 Entrada-Hora |
 *  12 Salida-Fecha | 13 Salida-Hora | 14 RUT Empleador | 15 Dentro Recinto (Entrada) |
 *  16 Dentro Recinto (Salida)
 */
import { parsearFecha, parsearHora } from "@/lib/modelo/fechas";
import { normalizarRut, rutValido } from "@/lib/modelo/rut";
import { limpiarTexto, textoONulo } from "@/lib/modelo/texto";
import type { FechaISO, Hora } from "@/lib/modelo/tipos";

export interface FilaImportada {
  /** Número de fila en el archivo (1 = primera fila de la hoja), para mostrar al usuario. */
  fila: number;
  rut: string;
  codigo: string;
  nombre: string;
  especialidad: string;
  area: string;
  contrato: string;
  supervisor: string;
  turno: string | null;
  /** Fecha de entrada, o de salida si no hay entrada. Forma la clave junto al RUT. */
  fecha: FechaISO;
  horaEntrada: Hora | null;
  fechaSalida: FechaISO | null;
  horaSalida: Hora | null;
  rutEmpleador: string | null;
  dentroRecintoEntrada: string | null;
  dentroRecintoSalida: string | null;
  advertencias: string[];
}

export interface ErrorFila {
  fila: number;
  rut: string;
  nombre: string;
  motivo: string;
}

export interface ResultadoInterpretacion {
  filas: FilaImportada[];
  errores: ErrorFila[];
  /** Filas vacías ignoradas (no son errores). */
  vacias: number;
  desde: FechaISO | null;
  hasta: FechaISO | null;
}

export class FormatoNoReconocido extends Error {}

const normal = (v: unknown) =>
  limpiarTexto(v)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Busca la fila de encabezado: la que tiene "RUT" en la columna 1 y "Nombre" en la 2. */
function buscarEncabezado(celdas: unknown[][]): number {
  const limite = Math.min(celdas.length, 15);
  for (let i = 0; i < limite; i++) {
    const r = celdas[i] ?? [];
    if (normal(r[1]) === "rut" && normal(r[2]).startsWith("nombre")) return i;
  }
  return -1;
}

export function interpretarFilas(celdas: unknown[][]): ResultadoInterpretacion {
  const enc = buscarEncabezado(celdas);
  if (enc < 0) {
    throw new FormatoNoReconocido(
      "No se encontró el encabezado (columnas Código, RUT, Nombre…). ¿Es el archivo del control de acceso?",
    );
  }
  const cab = celdas[enc] ?? [];
  if (!normal(cab[10]).startsWith("entrada") || !normal(cab[12]).startsWith("salida")) {
    throw new FormatoNoReconocido(
      "Las columnas de Entrada y Salida no están donde se esperaban (columnas K y M).",
    );
  }
  // Segunda fila de encabezado ("Fecha", "Hora" bajo Entrada/Salida) — opcional.
  const sub = celdas[enc + 1] ?? [];
  const inicio = normal(sub[10]) === "fecha" ? enc + 2 : enc + 1;

  const filas: FilaImportada[] = [];
  const errores: ErrorFila[] = [];
  let vacias = 0;
  let desde: FechaISO | null = null;
  let hasta: FechaISO | null = null;

  for (let i = inicio; i < celdas.length; i++) {
    const r = celdas[i] ?? [];
    const numFila = i + 1;
    if (r.every((c) => textoONulo(c) === null)) {
      vacias++;
      continue;
    }

    const rutTexto = limpiarTexto(r[1]);
    const rut = normalizarRut(rutTexto);
    const nombre = [r[2], r[3], r[4]].map(limpiarTexto).filter(Boolean).join(" ");
    const err = (motivo: string) => errores.push({ fila: numFila, rut: rutTexto, nombre, motivo });

    if (!rut) {
      err(rutTexto ? `RUT inválido: "${rutTexto}"` : "Fila sin RUT");
      continue;
    }
    if (!nombre) {
      err("Fila sin nombre");
      continue;
    }

    const fechaEntrada = parsearFecha(r[10]);
    const horaEntrada = parsearHora(r[11]);
    const fechaSalida = parsearFecha(r[12]);
    const horaSalida = parsearHora(r[13]);

    if (textoONulo(r[10]) && !fechaEntrada) {
      err(`Fecha de entrada inválida: "${limpiarTexto(r[10])}"`);
      continue;
    }
    if (textoONulo(r[12]) && !fechaSalida) {
      err(`Fecha de salida inválida: "${limpiarTexto(r[12])}"`);
      continue;
    }
    if (textoONulo(r[11]) && !horaEntrada) {
      err(`Hora de entrada inválida: "${limpiarTexto(r[11])}"`);
      continue;
    }
    if (textoONulo(r[13]) && !horaSalida) {
      err(`Hora de salida inválida: "${limpiarTexto(r[13])}"`);
      continue;
    }

    // Una marca sin su fecha (o fecha sin hora) se considera ausente.
    const entrada = fechaEntrada && horaEntrada ? horaEntrada : null;
    const salida = fechaSalida && horaSalida ? horaSalida : null;
    const fecha = (entrada ? fechaEntrada : null) ?? (salida ? fechaSalida : null);
    if (!fecha || (!entrada && !salida)) {
      err("La fila no tiene marca de entrada ni de salida");
      continue;
    }
    if (entrada && salida && fechaSalida! < fechaEntrada!) {
      err("La salida es anterior a la entrada");
      continue;
    }

    const advertencias: string[] = [];
    if (!rutValido(rut)) advertencias.push("El dígito verificador del RUT no cuadra");
    if (entrada && salida && fechaSalida! > fechaEntrada! && horaSalida! >= horaEntrada!)
      advertencias.push("La salida es más de 24 h después de la entrada");

    filas.push({
      fila: numFila,
      rut,
      codigo: limpiarTexto(r[0]),
      nombre,
      especialidad: limpiarTexto(r[5]),
      area: limpiarTexto(r[6]),
      contrato: limpiarTexto(r[7]),
      supervisor: limpiarTexto(r[8]).toUpperCase(),
      turno: textoONulo(r[9]),
      fecha,
      horaEntrada: entrada,
      fechaSalida: salida ? fechaSalida : null,
      horaSalida: salida,
      rutEmpleador: textoONulo(r[14]),
      dentroRecintoEntrada: textoONulo(r[15]),
      dentroRecintoSalida: textoONulo(r[16]),
      advertencias,
    });
    if (!desde || fecha < desde) desde = fecha;
    if (!hasta || fecha > hasta) hasta = fecha;
  }

  return { filas, errores, vacias, desde, hasta };
}
