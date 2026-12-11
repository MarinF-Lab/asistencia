/**
 * Modelo de datos de Firestore.
 *
 * Convenciones:
 * - Fechas de calendario como string "AAAA-MM-DD" (zona America/Santiago), para
 *   poder consultar por rango con comparaciones de texto.
 * - Horas como string "HH:mm:ss".
 * - Momentos (cuándo se creó/cargó algo) como Timestamp de Firestore.
 * - RUT siempre normalizado: sin puntos, con guion y DV en mayúscula ("18426111-1").
 *
 * El tipo genérico `T` de los campos de momento permite usar el Timestamp del SDK
 * web o del Admin SDK sin acoplar este módulo a ninguno de los dos.
 */

export type FechaISO = string; // "AAAA-MM-DD"
export type Hora = string; // "HH:mm:ss"

export const ROLES = ["admin", "supervisor", "consulta"] as const;
export type Rol = (typeof ROLES)[number];

/** Custom claims de Firebase Auth que leen las reglas de seguridad. */
export interface ClaimsUsuario {
  rol: Rol;
  /** Solo rol "supervisor": nombre exacto del supervisor tal como viene en el archivo. */
  supervisor?: string;
}

/** trabajadores/{rut} */
export interface Trabajador<T = unknown> {
  rut: string;
  codigo: string;
  nombre: string; // nombre completo: nombres + primer + segundo apellido
  especialidad: string;
  area: string;
  supervisor: string;
  turno: string | null;
  contrato: string;
  rutEmpleador: string | null;
  activo: boolean;
  fechaIngreso: FechaISO; // por defecto, la primera marcación
  /** Fecha desde la que queda inactivo (no se marca "Ausente" después). */
  fechaBaja: FechaISO | null;
  /** Fecha de la marcación más reciente usada para actualizar supervisor/área/turno. */
  ultimaMarcacion: FechaISO;
  /**
   * Horario semanal editado por el administrador (7 posiciones, 0 = domingo; null = libre).
   * Es independiente de `turno`, que viene del archivo. Ver lib/horas-extras/horario.ts.
   */
  horario?: ({ entrada: string; salida: string } | null)[] | null;
  /**
   * true cuando la fecha de ingreso viene de la nómina de ctrlit o la corrigió el administrador:
   * la importación de asistencias ya no la adelanta a la primera marcación.
   */
  fechaIngresoOficial?: boolean;
  /** Datos de la nómina de trabajadores de ctrlit (exportTrab). */
  nombres?: string;
  primerApellido?: string;
  segundoApellido?: string;
  tipoCosto?: string;
  email?: string;
  estadoCivil?: string;
  sexo?: string;
  fechaNacimiento?: FechaISO | null;
  domicilio?: string;
  comuna?: string;
  actualizadoEn: T;
}

/** marcaciones/{rut}_{AAAA-MM-DD}[_n] */
export interface Marcacion<T = unknown> {
  rut: string;
  nombre: string; // desnormalizado
  codigo: string;
  especialidad: string;
  area: string;
  supervisor: string;
  contrato: string;
  /** Fecha de la marca de entrada (o de salida si no hay entrada). Parte de la clave única. */
  fecha: FechaISO;
  horaEntrada: Hora | null;
  fechaSalida: FechaISO | null;
  horaSalida: Hora | null;
  turno: string | null; // "08:00-16:30" o null
  rutEmpleador: string | null;
  dentroRecintoEntrada: string | null;
  dentroRecintoSalida: string | null;
  archivoOrigen: string;
  importacionId: string;
  cargadoPor: string; // uid
  cargadoEn: T;
}

/**
 * justificaciones/{autoId}
 * Una justificación cubre a UN trabajador; justificar a varios crea un documento por cada uno.
 */
export interface Justificacion<T = unknown> {
  rut: string;
  nombre: string;
  supervisor: string;
  desde: FechaISO;
  hasta: FechaISO; // siempre presente; igual a `desde` si es un solo día
  tipo: string;
  observacion: string;
  adjuntoUrl: string | null;
  adjuntoRuta: string | null; // ruta en Storage, para poder borrarlo
  creadoPor: string; // uid
  creadoPorNombre: string;
  creadoEn: T;
  actualizadoPor: string | null;
  actualizadoEn: T | null;
}

/** tiposJustificacion/{slug} */
export interface TipoJustificacion {
  nombre: string;
  orden: number;
  activo: boolean;
}

/** feriados/{AAAA-MM-DD} */
export interface Feriado {
  fecha: FechaISO;
  descripcion: string;
}

/** usuarios/{uid} — solo se escribe desde el servidor (Admin SDK). */
export interface Usuario<T = unknown> {
  uid: string;
  nombre: string;
  email: string;
  rol: Rol;
  supervisor: string | null;
  activo: boolean;
  creadoEn: T;
}

export const ACCIONES_AUDITORIA = [
  "importar",
  "marcaciones.eliminar",
  "justificacion.crear",
  "justificacion.editar",
  "justificacion.eliminar",
  "trabajador.editar",
  "feriado.editar",
  "tipoJustificacion.editar",
  "usuario.crear",
  "usuario.editar",
  "exportar",
  "horasExtras.crear",
  "horasExtras.editar",
  "horasExtras.eliminar",
  "tarifas.editar",
  "configuracion.editar",
] as const;
export type AccionAuditoria = (typeof ACCIONES_AUDITORIA)[number];

/** auditoria/{autoId} — solo se crea, nunca se edita ni borra. */
export interface RegistroAuditoria<T = unknown> {
  accion: AccionAuditoria;
  uid: string;
  usuarioNombre: string;
  fecha: T;
  /** Texto legible, ej. "Importó 643 marcaciones de Asistencia_20-11-2026.xls". */
  detalle: string;
  /** Datos estructurados opcionales (ids afectados, conteos, etc.). */
  datos?: Record<string, unknown>;
}

/** Estados calculados por trabajador y día (Fase 4). */
export const ESTADOS = [
  "Presente",
  "En turno",
  "Falta salida",
  "Falta entrada",
  "Libre",
  "Ausente",
  "Justificado",
] as const;
export type Estado = (typeof ESTADOS)[number];
