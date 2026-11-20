import type { EstadoTotal } from "./estados";

/**
 * Porcentaje de asistencia = días con marca (Presente + faltas de marca) sobre los días que se
 * esperaba que trabajara sin justificación (esos mismos + Ausente). Las justificaciones no
 * penalizan: no cuentan ni a favor ni en contra. Devuelve null si no hay días evaluables.
 */
export function porcentajeAsistencia(t: Record<EstadoTotal, number>): number | null {
  const asistio = t.Presente + t["Falta entrada"] + t["Falta salida"];
  const esperados = asistio + t.Ausente;
  return esperados ? Math.round((asistio / esperados) * 1000) / 10 : null;
}

export const EXPLICACION_PORCENTAJE =
  "Días con marca (Presente, Falta entrada o Falta salida) sobre días hábiles esperados. Los días justificados no se cuentan.";
