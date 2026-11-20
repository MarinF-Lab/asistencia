import "server-only";
import type { DecodedIdToken } from "firebase-admin/auth";
import { FieldValue } from "firebase-admin/firestore";
import { authAdmin, dbAdmin } from "./admin";
import { COL } from "@/lib/modelo/colecciones";
import type { AccionAuditoria } from "@/lib/modelo/tipos";

export class ErrorHttp extends Error {
  constructor(
    public estado: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

/** Verifica el ID token del encabezado Authorization y que el usuario sea administrador. */
export async function verificarAdmin(req: Request): Promise<DecodedIdToken> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new ErrorHttp(401, "Falta iniciar sesión.");
  let decod: DecodedIdToken;
  try {
    decod = await authAdmin().verifyIdToken(token, true);
  } catch {
    throw new ErrorHttp(401, "Sesión inválida o expirada. Vuelve a ingresar.");
  }
  if (decod.rol !== "admin") throw new ErrorHttp(403, "Solo un administrador puede hacer esto.");
  return decod;
}

export async function registrarAuditoria(
  quien: DecodedIdToken,
  accion: AccionAuditoria,
  detalle: string,
  datos?: Record<string, unknown>,
) {
  await dbAdmin()
    .collection(COL.auditoria)
    .add({
      accion,
      uid: quien.uid,
      usuarioNombre: quien.name ?? quien.email ?? quien.uid,
      fecha: FieldValue.serverTimestamp(),
      detalle,
      ...(datos ? { datos } : {}),
    });
}

/**
 * Pide a Firebase Auth que envíe el correo "elige tu contraseña" (restablecimiento), en español.
 * Así el administrador nunca conoce ni comparte contraseñas.
 */
export async function enviarCorreoContrasena(email: string) {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) throw new Error("Falta NEXT_PUBLIC_FIREBASE_API_KEY");
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Firebase-Locale": "es-419" },
    body: JSON.stringify({ requestType: "PASSWORD_RESET", email }),
  });
  if (!res.ok) throw new ErrorHttp(502, "El usuario quedó creado, pero no se pudo enviar el correo. Usa “Reenviar correo”.");
}

/** Convierte cualquier error en una respuesta JSON { error } con el código adecuado. */
export function respuestaError(e: unknown): Response {
  if (e instanceof ErrorHttp) return Response.json({ error: e.message }, { status: e.estado });
  const code = (e as { code?: string })?.code ?? "";
  if (code === "auth/email-already-exists")
    return Response.json({ error: "Ya existe un usuario con ese correo." }, { status: 409 });
  if (code === "auth/invalid-password")
    return Response.json({ error: "La contraseña debe tener al menos 6 caracteres." }, { status: 400 });
  if (code === "auth/user-not-found")
    return Response.json({ error: "El usuario no existe." }, { status: 404 });
  console.error(e);
  const msg = e instanceof Error && e.message.startsWith("Faltan FIREBASE_ADMIN")
    ? "El servidor no tiene configuradas las credenciales de Firebase Admin."
    : "Error interno del servidor.";
  return Response.json({ error: msg }, { status: 500 });
}
