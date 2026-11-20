"use client";

import { collection, doc, getDocs, serverTimestamp, type WriteBatch } from "firebase/firestore";
import { db } from "@/lib/firebase/cliente";
import type { UsuarioSesion } from "@/lib/auth/sesion";
import { COL } from "@/lib/modelo/colecciones";
import type { AccionAuditoria, Feriado, TipoJustificacion } from "@/lib/modelo/tipos";

export type TipoConId = TipoJustificacion & { id: string };

export async function cargarTipos(): Promise<TipoConId[]> {
  const snap = await getDocs(collection(db(), COL.tiposJustificacion));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as TipoJustificacion) }))
    .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
}

export async function cargarFeriados(): Promise<Feriado[]> {
  const snap = await getDocs(collection(db(), COL.feriados));
  return snap.docs.map((d) => d.data() as Feriado).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Agrega al lote un registro de auditoría (las reglas exigen uid propio y fecha = hora del servidor). */
export function auditarEnLote(
  lote: WriteBatch,
  usuario: UsuarioSesion,
  accion: AccionAuditoria,
  detalle: string,
  datos?: Record<string, unknown>,
) {
  lote.set(doc(collection(db(), COL.auditoria)), {
    accion,
    uid: usuario.uid,
    usuarioNombre: usuario.nombre,
    fecha: serverTimestamp(),
    detalle: detalle.slice(0, 2000),
    ...(datos ? { datos } : {}),
  });
}
