/**
 * Publica firestore.rules y crea los índices de firestore.indexes.json usando la cuenta
 * de servicio de .env.local (alternativa a `firebase deploy --only firestore` cuando no
 * se puede usar `firebase login`). Es idempotente: los índices existentes se omiten.
 *
 * Uso:  npm run desplegar-firestore
 */
import { existsSync, readFileSync } from "node:fs";
import { getSecurityRules } from "firebase-admin/security-rules";
import { appAdmin } from "../src/lib/firebase/admin";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

interface IndiceJson {
  collectionGroup: string;
  queryScope: string;
  fields: { fieldPath: string; order?: string; arrayConfig?: string }[];
}

async function publicarReglas() {
  const fuente = readFileSync("firestore.rules", "utf8");
  const ruleset = await getSecurityRules(appAdmin()).releaseFirestoreRulesetFromSource(fuente);
  console.log(`Reglas publicadas (ruleset ${ruleset.name.split("/").pop()}).`);
}

async function crearIndices() {
  const app = appAdmin();
  const proyecto = process.env.FIREBASE_ADMIN_PROJECT_ID!;
  const { access_token } = await app.options.credential!.getAccessToken();
  const { indexes } = JSON.parse(readFileSync("firestore.indexes.json", "utf8")) as {
    indexes: IndiceJson[];
  };
  const base = `https://firestore.googleapis.com/v1/projects/${proyecto}/databases/(default)/collectionGroups`;

  let creados = 0;
  let existentes = 0;
  for (const ind of indexes) {
    const nombre = `${ind.collectionGroup} (${ind.fields.map((f) => `${f.fieldPath} ${f.order === "DESCENDING" ? "↓" : "↑"}`).join(", ")})`;
    const res = await fetch(`${base}/${ind.collectionGroup}/indexes`, {
      method: "POST",
      headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ queryScope: ind.queryScope, fields: ind.fields }),
    });
    if (res.ok) {
      creados++;
      console.log(`  + ${nombre}`);
    } else if (res.status === 409) {
      existentes++;
      console.log(`  = ${nombre} (ya existía)`);
    } else if (res.status === 403) {
      console.log(
        "La cuenta de servicio no tiene permiso para crear índices. Créalos con\n" +
          "  firebase deploy --only firestore:indexes   (después de firebase login)\n" +
          "o desde el enlace que muestra Firestore la primera vez que una consulta lo necesite.",
      );
      return;
    } else {
      const err = await res.json().catch(() => ({}));
      throw new Error(`No se pudo crear ${nombre}: ${res.status} ${err.error?.message ?? ""}`);
    }
  }
  console.log(`Índices: ${creados} creados, ${existentes} ya existían. Tardan unos minutos en quedar listos.`);
}

async function main() {
  await publicarReglas();
  await crearIndices();
}

main().catch((e) => {
  console.error("Error:", e.message ?? e);
  process.exit(1);
});
