import type { Rol } from "@/lib/modelo/tipos";

export const NOMBRE_ROL: Record<Rol, string> = {
  admin: "Administrador",
  supervisor: "Supervisor",
  consulta: "Consulta",
};

export type Seccion =
  | "panel"
  | "control"
  | "consulta"
  | "justificaciones"
  | "trabajadores"
  | "horasExtras"
  | "importar"
  | "configuracion"
  | "auditoria";

/** Qué roles pueden entrar a cada sección. Las reglas de Firestore son la barrera real. */
export const ACCESO: Record<Seccion, Rol[]> = {
  panel: ["admin", "supervisor", "consulta"],
  control: ["admin", "supervisor", "consulta"],
  consulta: ["admin", "supervisor", "consulta"],
  justificaciones: ["admin", "supervisor", "consulta"],
  trabajadores: ["admin", "supervisor", "consulta"],
  horasExtras: ["admin", "supervisor", "consulta"],
  importar: ["admin"],
  configuracion: ["admin"],
  auditoria: ["admin"],
};

export function puedeVer(rol: Rol | null | undefined, seccion: Seccion): boolean {
  return !!rol && ACCESO[seccion].includes(rol);
}

/** Crear/editar justificaciones: admin y supervisor (este último solo de su equipo). */
export function puedeJustificar(rol: Rol | null | undefined): boolean {
  return rol === "admin" || rol === "supervisor";
}

export function esRol(valor: unknown): valor is Rol {
  return valor === "admin" || valor === "supervisor" || valor === "consulta";
}
