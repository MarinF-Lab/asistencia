"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/** Firebase Storage es opcional: si no está habilitado, los adjuntos quedan desactivados. */
export const storageHabilitado =
  process.env.NEXT_PUBLIC_STORAGE_HABILITADO === "true" && !!config.storageBucket;

export function appCliente(): FirebaseApp {
  return getApps().length ? getApp() : initializeApp(config);
}

export function auth(): Auth {
  return getAuth(appCliente());
}

export function db(): Firestore {
  return getFirestore(appCliente());
}

/** Devuelve null si Storage no está habilitado. */
export function storage(): FirebaseStorage | null {
  return storageHabilitado ? getStorage(appCliente()) : null;
}
