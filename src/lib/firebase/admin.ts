/**
 * Firebase Admin SDK. SOLO para código de servidor (rutas de Next.js y scripts).
 * Nunca importar desde componentes de cliente: usa la clave privada de la cuenta de servicio.
 */
import { cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

export function appAdmin(): App {
  if (getApps().length) return getApp();
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  // En .env.local la clave viene con "\n" literales; se convierten en saltos de línea reales.
  // (En Vercel puede quedar con las comillas del .env: se quitan si están.)
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.trim()
    .replace(/^"|"$/g, "")
    .replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Faltan FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL o FIREBASE_ADMIN_PRIVATE_KEY en .env.local",
    );
  }
  return initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
}

export function authAdmin(): Auth {
  return getAuth(appAdmin());
}

export function dbAdmin(): Firestore {
  return getFirestore(appAdmin());
}
