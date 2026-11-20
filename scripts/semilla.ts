/**
 * Precarga feriados de Chile 2026–2027 y tipos de justificación en Firestore.
 * Es idempotente: solo crea los documentos que no existen (no pisa tus ediciones).
 *
 * Uso:  npm run semilla
 * Requiere las variables FIREBASE_ADMIN_* en .env.local.
 */
import { existsSync } from "node:fs";
import { FieldValue } from "firebase-admin/firestore";
import { dbAdmin } from "../src/lib/firebase/admin";
import { COL, slug } from "../src/lib/modelo/colecciones";
import { FERIADOS_CHILE, TIPOS_JUSTIFICACION } from "../src/lib/modelo/semilla";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

async function crearSiNoExiste(
  coleccion: string,
  docs: { id: string; data: Record<string, unknown> }[],
): Promise<number> {
  const db = dbAdmin();
  const refs = docs.map((d) => db.collection(coleccion).doc(d.id));
  const existentes = await db.getAll(...refs);
  const batch = db.batch();
  let creados = 0;
  existentes.forEach((snap, i) => {
    if (!snap.exists) {
      batch.set(refs[i], docs[i].data);
      creados++;
    }
  });
  if (creados) await batch.commit();
  return creados;
}

async function main() {
  const feriados = await crearSiNoExiste(
    COL.feriados,
    FERIADOS_CHILE.map((f) => ({ id: f.fecha, data: { ...f } })),
  );
  const tipos = await crearSiNoExiste(
    COL.tiposJustificacion,
    TIPOS_JUSTIFICACION.map((nombre, i) => ({
      id: slug(nombre),
      data: { nombre, orden: i + 1, activo: true },
    })),
  );
  await dbAdmin().collection(COL.auditoria).add({
    accion: "feriado.editar",
    uid: "sistema",
    usuarioNombre: "Script de precarga",
    fecha: FieldValue.serverTimestamp(),
    detalle: `Precarga: ${feriados} feriados y ${tipos} tipos de justificación creados.`,
  });
  console.log(`Feriados creados: ${feriados} de ${FERIADOS_CHILE.length}`);
  console.log(`Tipos de justificación creados: ${tipos} de ${TIPOS_JUSTIFICACION.length}`);
}

main().catch((e) => {
  console.error("Error en la precarga:", e.message ?? e);
  process.exit(1);
});
