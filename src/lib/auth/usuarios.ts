import { limpiarTexto } from "@/lib/modelo/texto";
import type { ClaimsUsuario, Rol } from "@/lib/modelo/tipos";
import { esRol } from "./permisos";

export interface DatosUsuarioNuevo {
  nombre: string;
  email: string;
  /** Opcional: si no viene, se envía un correo para que la persona elija su contraseña. */
  clave: string | null;
  rol: Rol;
  supervisor: string | null;
}

export interface CambiosUsuario {
  nombre?: string;
  rol?: Rol;
  supervisor?: string | null;
  activo?: boolean;
  clave?: string;
}

type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string };

function validarRolSupervisor(rol: Rol, supervisor: unknown): Resultado<string | null> {
  if (rol !== "supervisor") return { ok: true, valor: null };
  const s = limpiarTexto(supervisor).toUpperCase();
  if (!s) return { ok: false, error: "Un supervisor debe estar vinculado a un nombre de supervisor." };
  return { ok: true, valor: s };
}

/** Valida el cuerpo de "crear usuario". Función pura (se prueba sin Firebase). */
export function validarUsuarioNuevo(cuerpo: unknown): Resultado<DatosUsuarioNuevo> {
  const c = (cuerpo ?? {}) as Record<string, unknown>;
  const nombre = limpiarTexto(c.nombre);
  const email = limpiarTexto(c.email).toLowerCase();
  const clave = typeof c.clave === "string" && c.clave !== "" ? c.clave : null;
  if (!nombre) return { ok: false, error: "Falta el nombre." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Correo inválido." };
  if (clave !== null && clave.length < 6) return { ok: false, error: "La contraseña debe tener al menos 6 caracteres." };
  if (!esRol(c.rol)) return { ok: false, error: "Rol inválido." };
  const sup = validarRolSupervisor(c.rol, c.supervisor);
  if (!sup.ok) return sup;
  return { ok: true, valor: { nombre, email, clave, rol: c.rol, supervisor: sup.valor } };
}

/** Valida el cuerpo de "editar usuario". `rolActual` se usa si no viene un rol nuevo. */
export function validarCambiosUsuario(cuerpo: unknown, rolActual: Rol): Resultado<CambiosUsuario> {
  const c = (cuerpo ?? {}) as Record<string, unknown>;
  const out: CambiosUsuario = {};
  if (c.nombre !== undefined) {
    const n = limpiarTexto(c.nombre);
    if (!n) return { ok: false, error: "El nombre no puede quedar vacío." };
    out.nombre = n;
  }
  if (c.rol !== undefined && !esRol(c.rol)) return { ok: false, error: "Rol inválido." };
  const rol = (c.rol as Rol | undefined) ?? rolActual;
  if (c.rol !== undefined || c.supervisor !== undefined) {
    const sup = validarRolSupervisor(rol, c.supervisor);
    if (!sup.ok) return sup;
    out.rol = rol;
    out.supervisor = sup.valor;
  }
  if (c.activo !== undefined) {
    if (typeof c.activo !== "boolean") return { ok: false, error: "Valor de activo inválido." };
    out.activo = c.activo;
  }
  if (c.clave !== undefined) {
    if (typeof c.clave !== "string" || c.clave.length < 6)
      return { ok: false, error: "La contraseña debe tener al menos 6 caracteres." };
    out.clave = c.clave;
  }
  return { ok: true, valor: out };
}

export function claimsDe(rol: Rol, supervisor: string | null): ClaimsUsuario {
  return rol === "supervisor" && supervisor ? { rol, supervisor } : { rol };
}
