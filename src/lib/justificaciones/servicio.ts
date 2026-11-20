"use client";

import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Timestamp,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, storage } from "@/lib/firebase/cliente";
import type { UsuarioSesion } from "@/lib/auth/sesion";
import { auditarEnLote } from "@/lib/datos/catalogos";
import { COL, MAX_OPS_LOTE } from "@/lib/modelo/colecciones";
import { formatearFecha } from "@/lib/modelo/fechas";
import type { FechaISO } from "@/lib/modelo/tipos";

export interface JustificacionListado {
  id: string;
  rut: string;
  nombre: string;
  supervisor: string;
  desde: FechaISO;
  hasta: FechaISO;
  tipo: string;
  observacion: string;
  adjuntoUrl: string | null;
  creadoPorNombre: string;
  creadoEn: Date | null;
}

export interface TrabajadorBasico {
  rut: string;
  nombre: string;
  supervisor: string;
  area: string;
  activo: boolean;
}

const equipo = (u: UsuarioSesion) =>
  u.rol === "supervisor" && u.supervisor ? [where("supervisor", "==", u.supervisor)] : [];

export async function cargarJustificaciones(usuario: UsuarioSesion): Promise<JustificacionListado[]> {
  const snap = await getDocs(query(collection(db(), COL.justificaciones), ...equipo(usuario)));
  return snap.docs
    .map((d) => {
      const x = d.data();
      return {
        id: d.id,
        rut: x.rut,
        nombre: x.nombre,
        supervisor: x.supervisor,
        desde: x.desde,
        hasta: x.hasta,
        tipo: x.tipo,
        observacion: x.observacion ?? "",
        adjuntoUrl: x.adjuntoUrl ?? null,
        creadoPorNombre: x.creadoPorNombre ?? "",
        creadoEn: (x.creadoEn as Timestamp | null)?.toDate?.() ?? null,
      };
    })
    .sort((a, b) => (b.creadoEn?.getTime() ?? 0) - (a.creadoEn?.getTime() ?? 0));
}

export async function cargarTrabajadoresBasicos(usuario: UsuarioSesion): Promise<TrabajadorBasico[]> {
  const snap = await getDocs(query(collection(db(), COL.trabajadores), ...equipo(usuario)));
  return snap.docs
    .map((d) => {
      const x = d.data();
      return { rut: d.id, nombre: x.nombre, supervisor: x.supervisor, area: x.area, activo: x.activo !== false };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

const rango = (desde: string, hasta: string) =>
  desde === hasta ? formatearFecha(desde) : `${formatearFecha(desde)} al ${formatearFecha(hasta)}`;

async function subirAdjunto(rut: string, archivo: File): Promise<{ url: string; ruta: string }> {
  const st = storage();
  if (!st) throw new Error("Storage no está habilitado");
  const ruta = `adjuntos/${rut}/${Date.now()}-${archivo.name.replace(/[^\w.-]+/g, "_")}`;
  await uploadBytes(ref(st, ruta), archivo, { contentType: archivo.type });
  return { url: await getDownloadURL(ref(st, ruta)), ruta };
}

/** Crea una justificación por cada trabajador elegido, en lotes, con auditoría. */
export async function crearJustificaciones(params: {
  usuario: UsuarioSesion;
  trabajadores: TrabajadorBasico[];
  desde: FechaISO;
  hasta: FechaISO;
  tipo: string;
  observacion: string;
  adjunto: File | null;
}) {
  const { usuario, trabajadores, desde, hasta, tipo } = params;
  const observacion = params.observacion.trim();
  const base = db();
  // Por trabajador: hasta 2 operaciones por lote (justificación) + 1 de auditoría al final.
  for (let i = 0; i < trabajadores.length; i += MAX_OPS_LOTE - 1) {
    const grupo = trabajadores.slice(i, i + MAX_OPS_LOTE - 1);
    const lote = writeBatch(base);
    for (const t of grupo) {
      const adj = params.adjunto ? await subirAdjunto(t.rut, params.adjunto) : null;
      lote.set(doc(collection(base, COL.justificaciones)), {
        rut: t.rut,
        nombre: t.nombre,
        supervisor: t.supervisor,
        desde,
        hasta,
        tipo,
        observacion,
        adjuntoUrl: adj?.url ?? null,
        adjuntoRuta: adj?.ruta ?? null,
        creadoPor: usuario.uid,
        creadoPorNombre: usuario.nombre,
        creadoEn: serverTimestamp(),
        actualizadoPor: null,
        actualizadoEn: null,
      });
    }
    const nombres = grupo.map((t) => t.nombre);
    auditarEnLote(
      lote,
      usuario,
      "justificacion.crear",
      `Justificó ${rango(desde, hasta)} (${tipo}) a ${nombres.length === 1 ? nombres[0] : `${nombres.length} trabajadores: ${nombres.join(", ")}`}.`,
      { ruts: grupo.map((t) => t.rut), desde, hasta, tipo },
    );
    await lote.commit();
  }
}

export async function editarJustificacion(params: {
  usuario: UsuarioSesion;
  j: JustificacionListado;
  desde: FechaISO;
  hasta: FechaISO;
  tipo: string;
  observacion: string;
}) {
  const { usuario, j } = params;
  const lote = writeBatch(db());
  lote.update(doc(db(), COL.justificaciones, j.id), {
    desde: params.desde,
    hasta: params.hasta,
    tipo: params.tipo,
    observacion: params.observacion.trim(),
    actualizadoPor: usuario.uid,
    actualizadoEn: serverTimestamp(),
  });
  auditarEnLote(
    lote,
    usuario,
    "justificacion.editar",
    `Editó la justificación de ${j.nombre}: ${rango(j.desde, j.hasta)} ${j.tipo} → ${rango(params.desde, params.hasta)} ${params.tipo}.`,
    { id: j.id, rut: j.rut },
  );
  await lote.commit();
}

export async function eliminarJustificacion(usuario: UsuarioSesion, j: JustificacionListado) {
  const lote = writeBatch(db());
  lote.delete(doc(db(), COL.justificaciones, j.id));
  auditarEnLote(
    lote,
    usuario,
    "justificacion.eliminar",
    `Eliminó la justificación de ${j.nombre}: ${rango(j.desde, j.hasta)} (${j.tipo}).`,
    { id: j.id, rut: j.rut },
  );
  await lote.commit();
}
