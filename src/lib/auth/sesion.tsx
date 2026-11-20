"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { auth } from "@/lib/firebase/cliente";
import type { Rol } from "@/lib/modelo/tipos";
import { esRol } from "./permisos";

/**
 * Modo demostración: permite recorrer la app sin Firebase (elige un rol al entrar).
 * Se activa con NEXT_PUBLIC_MODO_DEMO=true o si falta la configuración de Firebase.
 */
export const MODO_DEMO =
  process.env.NEXT_PUBLIC_MODO_DEMO === "true" || !process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

export const SUPERVISOR_DEMO = "CONSTANZA ANDREA MEZA ARAYA";
const CLAVE_DEMO = "asistencia.demo.rol";

export interface UsuarioSesion {
  uid: string;
  nombre: string;
  email: string;
  rol: Rol;
  /** Nombre del supervisor vinculado (solo rol supervisor). */
  supervisor: string | null;
}

type Estado =
  | { tipo: "cargando" }
  | { tipo: "anonimo" }
  /** Inició sesión pero el administrador aún no le asigna un rol. */
  | { tipo: "sinRol"; email: string }
  | { tipo: "autenticado"; usuario: UsuarioSesion };

interface ContextoSesion {
  estado: Estado;
  usuario: UsuarioSesion | null;
  modoDemo: boolean;
  ingresar: (email: string, clave: string) => Promise<void>;
  ingresarDemo: (rol: Rol) => void;
  salir: () => Promise<void>;
  /** ID token para llamar a las rutas de servidor (/api/...). */
  token: () => Promise<string | null>;
}

const Contexto = createContext<ContextoSesion | null>(null);

function usuarioDemo(rol: Rol): UsuarioSesion {
  return {
    uid: `demo-${rol}`,
    nombre: rol === "supervisor" ? SUPERVISOR_DEMO : `Usuario ${rol}`,
    email: `${rol}@demo.local`,
    rol,
    supervisor: rol === "supervisor" ? SUPERVISOR_DEMO : null,
  };
}

function leerRolDemo(): Rol | null {
  try {
    const r = sessionStorage.getItem(CLAVE_DEMO);
    return esRol(r) ? r : null;
  } catch {
    return null;
  }
}

async function estadoDesdeUsuario(u: User | null): Promise<Estado> {
  if (!u) return { tipo: "anonimo" };
  const { claims } = await u.getIdTokenResult();
  if (!esRol(claims.rol)) return { tipo: "sinRol", email: u.email ?? "" };
  return {
    tipo: "autenticado",
    usuario: {
      uid: u.uid,
      nombre: u.displayName || u.email || "",
      email: u.email ?? "",
      rol: claims.rol,
      supervisor: typeof claims.supervisor === "string" ? claims.supervisor : null,
    },
  };
}

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ tipo: "cargando" });

  useEffect(() => {
    if (MODO_DEMO) {
      const rol = leerRolDemo();
      // Lectura única de sessionStorage al montar (no disponible en el servidor).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEstado(rol ? { tipo: "autenticado", usuario: usuarioDemo(rol) } : { tipo: "anonimo" });
      return;
    }
    return onIdTokenChanged(auth(), async (u) => setEstado(await estadoDesdeUsuario(u)));
  }, []);

  const ingresar = useCallback(async (email: string, clave: string) => {
    const cred = await signInWithEmailAndPassword(auth(), email.trim(), clave);
    // Fuerza un token nuevo por si el administrador cambió el rol recientemente.
    await cred.user.getIdToken(true);
    setEstado(await estadoDesdeUsuario(cred.user));
  }, []);

  const ingresarDemo = useCallback((rol: Rol) => {
    try {
      sessionStorage.setItem(CLAVE_DEMO, rol);
    } catch {
      /* sin almacenamiento: la sesión demo dura hasta recargar */
    }
    setEstado({ tipo: "autenticado", usuario: usuarioDemo(rol) });
  }, []);

  const salir = useCallback(async () => {
    if (MODO_DEMO) {
      try {
        sessionStorage.removeItem(CLAVE_DEMO);
      } catch {
        /* nada */
      }
      setEstado({ tipo: "anonimo" });
      return;
    }
    await signOut(auth());
  }, []);

  const token = useCallback(async () => {
    if (MODO_DEMO) return null;
    return (await auth().currentUser?.getIdToken()) ?? null;
  }, []);

  const valor = useMemo<ContextoSesion>(
    () => ({
      estado,
      usuario: estado.tipo === "autenticado" ? estado.usuario : null,
      modoDemo: MODO_DEMO,
      ingresar,
      ingresarDemo,
      salir,
      token,
    }),
    [estado, ingresar, ingresarDemo, salir, token],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): ContextoSesion {
  const c = useContext(Contexto);
  if (!c) throw new Error("useSesion debe usarse dentro de <ProveedorSesion>");
  return c;
}

/** Traduce los códigos de error de Firebase Auth a mensajes en español. */
export function mensajeErrorAuth(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-email":
      return "Correo o contraseña incorrectos.";
    case "auth/user-disabled":
      return "Tu usuario está desactivado. Habla con el administrador.";
    case "auth/too-many-requests":
      return "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
    case "auth/network-request-failed":
      return "Sin conexión. Revisa tu internet.";
    case "auth/operation-not-allowed":
      return "El inicio de sesión con correo no está activado en Firebase.";
    default:
      return "No se pudo iniciar sesión. Inténtalo de nuevo.";
  }
}
