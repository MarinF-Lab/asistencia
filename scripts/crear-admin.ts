/**
 * Crea el PRIMER administrador (o da rol de administrador a un usuario existente).
 * Los siguientes usuarios se crean desde la app (Configuración → Usuarios).
 *
 * No pide contraseña: crea la cuenta y Firebase envía al correo un enlace para que
 * la persona elija su propia contraseña.
 *
 * Uso:  npm run crear-admin -- correo@ejemplo.cl "Nombre Apellido"
 * Requiere FIREBASE_ADMIN_* y NEXT_PUBLIC_FIREBASE_API_KEY en .env.local.
 */
import { existsSync } from "node:fs";
import { FieldValue } from "firebase-admin/firestore";
import { authAdmin, dbAdmin } from "../src/lib/firebase/admin";
import { COL } from "../src/lib/modelo/colecciones";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

/** Pide a Firebase Auth que envíe el correo de "restablecer contraseña" (en español). */
async function enviarCorreoContrasena(email: string) {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) throw new Error("Falta NEXT_PUBLIC_FIREBASE_API_KEY en .env.local");
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Firebase-Locale": "es-419" },
    body: JSON.stringify({ requestType: "PASSWORD_RESET", email }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`No se pudo enviar el correo: ${err.error?.message ?? res.status}`);
  }
}

async function main() {
  const [emailArg, ...resto] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const email = emailArg?.trim().toLowerCase();
  const nombre = resto.join(" ").trim();
  if (!email || !nombre) {
    console.error('Uso: npm run crear-admin -- correo@ejemplo.cl "Nombre Apellido"');
    process.exit(1);
  }

  let uid: string;
  let nuevo = false;
  try {
    const existente = await authAdmin().getUserByEmail(email);
    uid = existente.uid;
    await authAdmin().updateUser(uid, { displayName: nombre, disabled: false });
    console.log(`El usuario ${email} ya existía; se le asigna el rol de administrador.`);
  } catch {
    uid = (await authAdmin().createUser({ email, displayName: nombre, emailVerified: false })).uid;
    nuevo = true;
    console.log(`Usuario ${email} creado.`);
  }

  await authAdmin().setCustomUserClaims(uid, { rol: "admin" });
  await dbAdmin().collection(COL.usuarios).doc(uid).set(
    { uid, nombre, email, rol: "admin", supervisor: null, activo: true, creadoEn: FieldValue.serverTimestamp() },
    { merge: true },
  );
  await dbAdmin().collection(COL.auditoria).add({
    accion: "usuario.crear",
    uid: "sistema",
    usuarioNombre: "Script crear-admin",
    fecha: FieldValue.serverTimestamp(),
    detalle: `Asignó rol de administrador a ${email}.`,
  });

  if (nuevo || process.argv.includes("--enviar-correo")) {
    await enviarCorreoContrasena(email);
    console.log(`Se envió a ${email} un correo para elegir la contraseña (revisa también Spam).`);
  }
  console.log("Listo.");
}

main().catch((e) => {
  console.error("Error:", e.message ?? e);
  process.exit(1);
});
