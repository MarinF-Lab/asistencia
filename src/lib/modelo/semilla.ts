import type { Feriado } from "./tipos";

/**
 * Feriados legales de Chile 2026 y 2027 (precarga). Son editables desde Configuración.
 * Ya incluyen los traslados por ley (Ley 19.668: San Pedro y San Pablo y Encuentro de
 * Dos Mundos se mueven al lunes). Verifícalos contra el calendario oficial: pueden
 * agregarse feriados por elecciones o leyes especiales.
 */
export const FERIADOS_CHILE: Feriado[] = [
  // 2026
  { fecha: "2026-01-01", descripcion: "Año Nuevo" },
  { fecha: "2026-04-03", descripcion: "Viernes Santo" },
  { fecha: "2026-04-04", descripcion: "Sábado Santo" },
  { fecha: "2026-05-01", descripcion: "Día Nacional del Trabajo" },
  { fecha: "2026-05-21", descripcion: "Día de las Glorias Navales" },
  { fecha: "2026-06-21", descripcion: "Día Nacional de los Pueblos Indígenas" },
  { fecha: "2026-06-29", descripcion: "San Pedro y San Pablo" },
  { fecha: "2026-07-16", descripcion: "Día de la Virgen del Carmen" },
  { fecha: "2026-08-15", descripcion: "Asunción de la Virgen" },
  { fecha: "2026-09-18", descripcion: "Independencia Nacional" },
  { fecha: "2026-09-19", descripcion: "Día de las Glorias del Ejército" },
  { fecha: "2026-10-12", descripcion: "Encuentro de Dos Mundos" },
  { fecha: "2026-10-31", descripcion: "Día de las Iglesias Evangélicas y Protestantes" },
  { fecha: "2026-11-01", descripcion: "Día de Todos los Santos" },
  { fecha: "2026-12-08", descripcion: "Inmaculada Concepción" },
  { fecha: "2026-12-25", descripcion: "Navidad" },
  // 2027
  { fecha: "2027-01-01", descripcion: "Año Nuevo" },
  { fecha: "2027-03-26", descripcion: "Viernes Santo" },
  { fecha: "2027-03-27", descripcion: "Sábado Santo" },
  { fecha: "2027-05-01", descripcion: "Día Nacional del Trabajo" },
  { fecha: "2027-05-21", descripcion: "Día de las Glorias Navales" },
  { fecha: "2027-06-21", descripcion: "Día Nacional de los Pueblos Indígenas" },
  { fecha: "2027-06-28", descripcion: "San Pedro y San Pablo (trasladado)" },
  { fecha: "2027-07-16", descripcion: "Día de la Virgen del Carmen" },
  { fecha: "2027-08-15", descripcion: "Asunción de la Virgen" },
  { fecha: "2027-09-18", descripcion: "Independencia Nacional" },
  { fecha: "2027-09-19", descripcion: "Día de las Glorias del Ejército" },
  { fecha: "2027-10-11", descripcion: "Encuentro de Dos Mundos (trasladado)" },
  { fecha: "2027-10-31", descripcion: "Día de las Iglesias Evangélicas y Protestantes" },
  { fecha: "2027-11-01", descripcion: "Día de Todos los Santos" },
  { fecha: "2027-12-08", descripcion: "Inmaculada Concepción" },
  { fecha: "2027-12-25", descripcion: "Navidad" },
];

export const TIPOS_JUSTIFICACION: string[] = [
  "Licencia médica",
  "Vacaciones",
  "Permiso con goce",
  "Permiso sin goce",
  "Olvido de marca",
  "Trabajo en terreno",
  "Capacitación",
  "Otro",
];
