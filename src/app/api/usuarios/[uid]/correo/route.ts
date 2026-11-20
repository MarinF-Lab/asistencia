import { authAdmin } from "@/lib/firebase/admin";
import {
  enviarCorreoContrasena,
  registrarAuditoria,
  respuestaError,
  verificarAdmin,
} from "@/lib/firebase/servidor";

/** Reenvía al usuario el correo para elegir (o restablecer) su contraseña. */
export async function POST(req: Request, ctx: RouteContext<"/api/usuarios/[uid]/correo">) {
  try {
    const admin = await verificarAdmin(req);
    const { uid } = await ctx.params;
    const u = await authAdmin().getUser(uid);
    if (!u.email) return Response.json({ error: "El usuario no tiene correo." }, { status: 400 });
    await enviarCorreoContrasena(u.email);
    await registrarAuditoria(admin, "usuario.editar", `Envió correo de contraseña a ${u.email}.`, { uid });
    return Response.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}
