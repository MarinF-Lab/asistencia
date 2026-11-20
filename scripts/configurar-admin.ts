/**
 * Copia las credenciales del JSON de la cuenta de servicio a .env.local
 * (FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, FIREBASE_ADMIN_PRIVATE_KEY),
 * conservando el resto de las variables. No muestra la clave en pantalla.
 *
 * Uso:  npm run configurar-admin -- "C:\ruta\al\archivo-de-la-cuenta.json"
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const ruta = process.argv[2];
if (!ruta || !existsSync(ruta)) {
  console.error('Indica la ruta del JSON: npm run configurar-admin -- "C:\\ruta\\clave.json"');
  process.exit(1);
}

const json = JSON.parse(readFileSync(ruta, "utf8"));
if (json.type !== "service_account" || !json.private_key || !json.client_email) {
  console.error("El archivo no parece una clave de cuenta de servicio de Firebase.");
  process.exit(1);
}

const nuevas: Record<string, string> = {
  FIREBASE_ADMIN_PROJECT_ID: json.project_id,
  FIREBASE_ADMIN_CLIENT_EMAIL: json.client_email,
  FIREBASE_ADMIN_PRIVATE_KEY: `"${String(json.private_key).replace(/\r?\n/g, "\\n")}"`,
};

const archivo = ".env.local";
const base = existsSync(archivo)
  ? readFileSync(archivo, "utf8")
  : existsSync(".env.example")
    ? readFileSync(".env.example", "utf8")
    : "";

const lineas = base.split(/\r?\n/);
const vistas = new Set<string>();
const salida = lineas.map((l) => {
  const m = /^([A-Z0-9_]+)=/.exec(l);
  if (m && m[1] in nuevas) {
    vistas.add(m[1]);
    return `${m[1]}=${nuevas[m[1]]}`;
  }
  return l;
});
for (const [k, v] of Object.entries(nuevas)) if (!vistas.has(k)) salida.push(`${k}=${v}`);

writeFileSync(archivo, salida.join("\n"));
console.log(`Credenciales de ${json.client_email} guardadas en ${archivo} (proyecto ${json.project_id}).`);
