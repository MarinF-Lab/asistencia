import { authAdmin, dbAdmin } from "@/lib/firebase/admin";
import { registrarAuditoria, respuestaError, verificarAdmin } from "@/lib/firebase/servidor";
import { claimsDe, validarCambiosUsuario } from "@/lib/auth/usuarios";
import { esRol } from "@/lib/auth/permisos";
import { COL } from "@/lib/modelo/colecciones";

/**
 * Edita un usuario: nombre, rol/supervisor (custom claims), activo (deshabilita el acceso)
 * o contraseña. Los cambios de rol se aplican cuando el usuario vuelve a ingresar.
 */
export async function PATCH(req: Request, ctx: RouteContext<"/api/usuarios/[uid]">) {
  try {
    const admin = await verificarAdmin(req);
    const { uid } = await ctx.params;
    const ref = dbAdmin().collection(COL.usuarios).doc(uid);
    const snap = await ref.get();
    if (!snap.exists) return Response.json({ error: "El usuario no existe." }, { status: 404 });
    const actual = snap.data()!;
    const rolActual = esRol(actual.rol) ? actual.rol : "consulta";

    const v = validarCambiosUsuario(await req.json().catch(() => null), rolActual);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    const c = v.valor;

    if (uid === admin.uid && (c.activo === false || (c.rol && c.rol !== "admin")))
      return Response.json(
        { error: "No puedes quitarte el rol de administrador ni desactivarte a ti mismo." },
        { status: 400 },
      );

    await authAdmin().updateUser(uid, {
      ...(c.nombre ? { displayName: c.nombre } : {}),
      ...(c.activo !== undefined ? { disabled: !c.activo } : {}),
      ...(c.clave ? { password: c.clave } : {}),
    });
    if (c.rol) {
      await authAdmin().setCustomUserClaims(uid, claimsDe(c.rol, c.supervisor ?? null));
      // Cierra las sesiones abiertas para que el nuevo rol se aplique de inmediato.
      await authAdmin().revokeRefreshTokens(uid);
    }
    if (c.activo === false) await authAdmin().revokeRefreshTokens(uid);

    const cambios: Record<string, unknown> = {};
    if (c.nombre) cambios.nombre = c.nombre;
    if (c.rol) {
      cambios.rol = c.rol;
      cambios.supervisor = c.supervisor ?? null;
    }
    if (c.activo !== undefined) cambios.activo = c.activo;
    if (Object.keys(cambios).length) await ref.update(cambios);

    const partes = [
      c.nombre && `nombre`,
      c.rol && `rol=${c.rol}${c.supervisor ? ` (${c.supervisor})` : ""}`,
      c.activo !== undefined && (c.activo ? "activado" : "desactivado"),
      c.clave && "contraseña",
    ].filter(Boolean);
    await registrarAuditoria(
      admin,
      "usuario.editar",
      `Editó el usuario ${actual.email}: ${partes.join(", ")}.`,
      { uid },
    );
    return Response.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}
