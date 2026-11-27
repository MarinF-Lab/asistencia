"use client";

/**
 * Eliminación de marcaciones por rango de fechas (solo administrador; lo exigen las reglas).
 * Las justificaciones y los trabajadores no se tocan.
 */
import { collection, doc, getDocs, query, where, writeBatch } from "firebase/firestore";
import type { UsuarioSesion } from "@/lib/auth/sesion";
import { auditarEnLote } from "@/lib/datos/catalogos";
import { db } from "@/lib/firebase/cliente";
import { COL, MAX_OPS_LOTE } from "@/lib/modelo/colecciones";
import type { FechaISO } from "@/lib/modelo/tipos";

export interface MarcacionBorrable {
  id: string;
  rut: string;
  nombre: string;
  area: string;
  fecha: FechaISO;
}

export async function buscarMarcaciones(desde: FechaISO, hasta: FechaISO): Promise<MarcacionBorrable[]> {
  const snap = await getDocs(
    query(collection(db(), COL.marcaciones), where("fecha", ">=", desde), where("fecha", "<=", hasta)),
  );
  return snap.docs.map((d) => {
    const x = d.data();
    return { id: d.id, rut: x.rut, nombre: x.nombre ?? "", area: x.area ?? "", fecha: x.fecha };
  });
}

/** Borra en lotes de hasta 500 operaciones; el registro de auditoría va en el último lote. */
export async function eliminarMarcaciones(
  usuario: UsuarioSesion,
  ids: string[],
  detalle: string,
  datos: Record<string, unknown>,
  alAvanzar?: (hechas: number, total: number) => void,
) {
  const base = db();
  const porLote = MAX_OPS_LOTE - 1;
  for (let i = 0; i < ids.length; i += porLote) {
    const lote = writeBatch(base);
    const grupo = ids.slice(i, i + porLote);
    grupo.forEach((id) => lote.delete(doc(base, COL.marcaciones, id)));
    if (i + porLote >= ids.length) auditarEnLote(lote, usuario, "marcaciones.eliminar", detalle, datos);
    await lote.commit();
    alAvanzar?.(Math.min(i + porLote, ids.length), ids.length);
  }
}
