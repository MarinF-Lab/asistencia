import { FieldValue } from "firebase-admin/firestore";
import { authAdmin, dbAdmin } from "@/lib/firebase/admin";
import {
  enviarCorreoContrasena,
  registrarAuditoria,
  respuestaError,
  verificarAdmin,
} from "@/lib/firebase/servidor";
import { claimsDe, validarUsuarioNuevo } from "@/lib/auth/usuarios";
import { NOMBRE_ROL } from "@/lib/auth/permisos";
import { COL } from "@/lib/modelo/colecciones";

/** Lista los usuarios (solo administrador). */
export async function GET(req: Request) {
  try {
    await verificarAdmin(req);
    const snap = await dbAdmin().collection(COL.usuarios).orderBy("nombre").get();
    const usuarios = snap.docs.map((d) => {
      const u = d.data();
      return {
        uid: d.id,
        nombre: u.nombre,
        email: u.email,
        rol: u.rol,
        supervisor: u.supervisor ?? null,
        activo: u.activo !== false,
      };
    });
    return Response.json({ usuarios });
  } catch (e) {
    return respuestaError(e);
  }
}

/** Crea un usuario de Firebase Auth, le asigna el rol (custom claims) y guarda su perfil. */
export async function POST(req: Request) {
  try {
    const admin = await verificarAdmin(req);
    const v = validarUsuarioNuevo(await req.json().catch(() => null));
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    const { nombre, email, clave, rol, supervisor } = v.valor;

    const usuario = await authAdmin().createUser({
      email,
      ...(clave ? { password: clave } : {}),
      displayName: nombre,
    });
    await authAdmin().setCustomUserClaims(usuario.uid, claimsDe(rol, supervisor));
    await dbAdmin().collection(COL.usuarios).doc(usuario.uid).set({
      uid: usuario.uid,
      nombre,
      email,
      rol,
      supervisor,
      activo: true,
      creadoEn: FieldValue.serverTimestamp(),
    });
    await registrarAuditoria(
      admin,
      "usuario.crear",
      `Creó el usuario ${email} con rol ${NOMBRE_ROL[rol]}${supervisor ? ` (${supervisor})` : ""}.`,
      { uid: usuario.uid },
    );
    if (!clave) await enviarCorreoContrasena(email);
    return Response.json({ uid: usuario.uid, correoEnviado: !clave }, { status: 201 });
  } catch (e) {
    return respuestaError(e);
  }
}
