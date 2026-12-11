"use client";

/**
 * Lectura de lo guardado y escritura de la importación en Firestore (SDK web).
 * Solo el administrador puede escribir marcaciones y trabajadores (ver firestore.rules).
 */
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase/cliente";
import { COL, MAX_OPS_LOTE } from "@/lib/modelo/colecciones";
import type { FechaISO } from "@/lib/modelo/tipos";
import type { FilaImportada } from "./interpretar";
import type { CambioTrabajador, MarcacionGuardada, Operacion, TrabajadorGuardado } from "./plan";
import type { CambioFicha } from "./trabajadores";

export async function cargarMarcacionesGuardadas(
  desde: FechaISO,
  hasta: FechaISO,
): Promise<MarcacionGuardada[]> {
  const snap = await getDocs(
    query(collection(db(), COL.marcaciones), where("fecha", ">=", desde), where("fecha", "<=", hasta)),
  );
  return snap.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      rut: x.rut,
      fecha: x.fecha,
      horaEntrada: x.horaEntrada ?? null,
      fechaSalida: x.fechaSalida ?? null,
      horaSalida: x.horaSalida ?? null,
    };
  });
}

export async function cargarTrabajadoresGuardados(): Promise<Map<string, TrabajadorGuardado>> {
  const snap = await getDocs(collection(db(), COL.trabajadores));
  return new Map(
    snap.docs.map((d) => {
      const x = d.data();
      return [
        d.id,
        {
          rut: d.id,
          fechaIngreso: x.fechaIngreso,
          ultimaMarcacion: x.ultimaMarcacion ?? x.fechaIngreso,
          activo: x.activo !== false,
          fechaBaja: x.fechaBaja ?? null,
          fechaIngresoOficial: x.fechaIngresoOficial === true,
        },
      ];
    }),
  );
}

function datosMarcacion(f: FilaImportada, archivo: string, importacionId: string, uid: string) {
  return {
    rut: f.rut,
    nombre: f.nombre,
    codigo: f.codigo,
    especialidad: f.especialidad,
    area: f.area,
    supervisor: f.supervisor,
    contrato: f.contrato,
    fecha: f.fecha,
    horaEntrada: f.horaEntrada,
    fechaSalida: f.fechaSalida,
    horaSalida: f.horaSalida,
    turno: f.turno,
    rutEmpleador: f.rutEmpleador,
    dentroRecintoEntrada: f.dentroRecintoEntrada,
    dentroRecintoSalida: f.dentroRecintoSalida,
    archivoOrigen: archivo,
    importacionId,
    cargadoPor: uid,
    cargadoEn: serverTimestamp(),
  };
}

export interface ResumenEscritura {
  marcacionesEscritas: number;
  marcacionesBorradas: number;
  trabajadoresCreados: number;
  trabajadoresActualizados: number;
}

/**
 * Escribe todo en lotes de hasta 500 operaciones. Cada lote es atómico; si uno falla,
 * los anteriores ya quedaron guardados y se puede reintentar sin duplicar (los IDs son fijos).
 */
export async function escribirImportacion(params: {
  operaciones: Operacion[];
  trabajadores: CambioTrabajador[];
  archivo: string;
  usuario: { uid: string; nombre: string };
  detalleAuditoria: string;
  datosAuditoria: Record<string, unknown>;
  alAvanzar?: (hechas: number, total: number) => void;
}): Promise<ResumenEscritura> {
  const { operaciones, trabajadores, archivo, usuario } = params;
  const base = db();
  const importacionId = doc(collection(base, COL.auditoria)).id;

  type Op = (b: ReturnType<typeof writeBatch>) => void;
  const ops: Op[] = [];

  for (const t of trabajadores) {
    const ref = doc(base, COL.trabajadores, t.rut);
    const datos = { ...t.datos, actualizadoEn: serverTimestamp() };
    ops.push((b) => (t.nuevo ? b.set(ref, datos) : b.set(ref, datos, { merge: true })));
  }
  let escritas = 0;
  let borradas = 0;
  for (const o of operaciones) {
    const ref: DocumentReference = doc(base, COL.marcaciones, o.id);
    if (o.tipo === "set") {
      escritas++;
      const datos = datosMarcacion(o.fila, archivo, importacionId, usuario.uid);
      ops.push((b) => b.set(ref, datos));
    } else {
      borradas++;
      ops.push((b) => b.delete(ref));
    }
  }
  // El registro de auditoría va en el último lote.
  ops.push((b) =>
    b.set(doc(base, COL.auditoria, importacionId), {
      accion: "importar",
      uid: usuario.uid,
      usuarioNombre: usuario.nombre,
      fecha: serverTimestamp(),
      detalle: params.detalleAuditoria,
      datos: params.datosAuditoria,
    }),
  );

  const total = ops.length;
  for (let i = 0; i < total; i += MAX_OPS_LOTE) {
    const lote = writeBatch(base);
    ops.slice(i, i + MAX_OPS_LOTE).forEach((op) => op(lote));
    await lote.commit();
    params.alAvanzar?.(Math.min(i + MAX_OPS_LOTE, total), total);
  }

  return {
    marcacionesEscritas: escritas,
    marcacionesBorradas: borradas,
    trabajadoresCreados: trabajadores.filter((t) => t.nuevo).length,
    trabajadoresActualizados: trabajadores.filter((t) => !t.nuevo).length,
  };
}

// ---------------- Nómina de trabajadores (exportTrab de ctrlit) ----------------

/** Todos los trabajadores guardados, con sus datos completos, para comparar con la nómina. */
export async function cargarFichasGuardadas(): Promise<Map<string, Record<string, unknown>>> {
  const snap = await getDocs(collection(db(), COL.trabajadores));
  return new Map(snap.docs.map((d) => [d.id, d.data()]));
}

/** Crea o actualiza (con merge) los trabajadores de la nómina, en lotes, con su registro de auditoría. */
export async function escribirNomina(params: {
  cambios: CambioFicha[];
  usuario: { uid: string; nombre: string };
  detalleAuditoria: string;
  datosAuditoria: Record<string, unknown>;
  alAvanzar?: (hechas: number, total: number) => void;
}): Promise<{ creados: number; actualizados: number }> {
  const base = db();
  type Op = (b: ReturnType<typeof writeBatch>) => void;
  const ops: Op[] = params.cambios.map((c) => {
    const ref = doc(base, COL.trabajadores, c.rut);
    const datos = { ...c.datos, actualizadoEn: serverTimestamp() };
    return (b) => (c.nuevo ? b.set(ref, datos) : b.set(ref, datos, { merge: true }));
  });
  ops.push((b) =>
    b.set(doc(collection(base, COL.auditoria)), {
      accion: "importar",
      uid: params.usuario.uid,
      usuarioNombre: params.usuario.nombre,
      fecha: serverTimestamp(),
      detalle: params.detalleAuditoria,
      datos: params.datosAuditoria,
    }),
  );
  const total = ops.length;
  for (let i = 0; i < total; i += MAX_OPS_LOTE) {
    const lote = writeBatch(base);
    ops.slice(i, i + MAX_OPS_LOTE).forEach((op) => op(lote));
    await lote.commit();
    params.alAvanzar?.(Math.min(i + MAX_OPS_LOTE, total), total);
  }
  return {
    creados: params.cambios.filter((c) => c.nuevo).length,
    actualizados: params.cambios.filter((c) => !c.nuevo).length,
  };
}
