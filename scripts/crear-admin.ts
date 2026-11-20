/**
 * Crea el PRIMER administrador (o da rol de administrador a un usuario existente).
 * Los siguientes usuarios se crean desde la app (Configuración → Usuarios).
 *
 * Uso:  npm run crear-admin -- correo@ejemplo.cl "Nombre Apellido"
 * La contraseña se pide por teclado (solo si el usuario no existe).
 * Requiere las variables FIREBASE_ADMIN_* en .env.local.
 */
import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { FieldValue } from "firebase-admin/firestore";
import { authAdmin, dbAdmin } from "../src/lib/firebase/admin";
import { COL } from "../src/lib/modelo/colecciones";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

async function main() {
  const [email, ...resto] = process.argv.slice(2);
  const nombre = resto.join(" ").trim();
  if (!email || !nombre) {
    console.error('Uso: npm run crear-admin -- correo@ejemplo.cl "Nombre Apellido"');
    process.exit(1);
  }

  let uid: string;
  try {
    const existente = await authAdmin().getUserByEmail(email);
    uid = existente.uid;
    await authAdmin().updateUser(uid, { displayName: nombre, disabled: false });
    console.log(`El usuario ${email} ya existía; se le asigna el rol de administrador.`);
  } catch {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const clave = await rl.question("Contraseña para el nuevo administrador (mín. 6 caracteres): ");
    rl.close();
    if (clave.length < 6) {
      console.error("La contraseña debe tener al menos 6 caracteres.");
      process.exit(1);
    }
    uid = (await authAdmin().createUser({ email, password: clave, displayName: nombre })).uid;
    console.log(`Usuario ${email} creado.`);
  }

  await authAdmin().setCustomUserClaims(uid, { rol: "admin" });
  await dbAdmin().collection(COL.usuarios).doc(uid).set(
    {
      uid,
      nombre,
      email: email.toLowerCase(),
      rol: "admin",
      supervisor: null,
      activo: true,
      creadoEn: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  await dbAdmin().collection(COL.auditoria).add({
    accion: "usuario.crear",
    uid: "sistema",
    usuarioNombre: "Script crear-admin",
    fecha: FieldValue.serverTimestamp(),
    detalle: `Asignó rol de administrador a ${email}.`,
  });
  console.log("Listo: ya puedes ingresar a la app con ese correo.");
}

main().catch((e) => {
  console.error("Error:", e.message ?? e);
  process.exit(1);
});
