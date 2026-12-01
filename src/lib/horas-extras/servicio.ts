"use client";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Timestamp,
} from "firebase/firestore";
import type { UsuarioSesion } from "@/lib/auth/sesion";
import { auditarEnLote } from "@/lib/datos/catalogos";
import { db } from "@/lib/firebase/cliente";
import { COL, MAX_OPS_LOTE } from "@/lib/modelo/colecciones";
import { formatearFecha } from "@/lib/modelo/fechas";
import type { FechaISO, Hora } from "@/lib/modelo/tipos";
import {
  CONFIG_HE_DEFECTO,
  leerTarifa,
  tarifaParaGuardar,
  type CambioFicha,
  type ConfigHorasExtras,
  type HoraExtra,
  type OrigenHE,
  type Tarifa,
  type TarifaGuardada,
} from "./modelo";

export type HoraExtraListado = Omit<HoraExtra, "creadoEn" | "actualizadoEn"> & { id: string; creadoEn: Date | null };

export interface DatosHE {
  rut: string;
  nombre: string;
  supervisor: string;
  area: string;
  fecha: FechaISO;
  horas50: number;
  horas100: number;
  faena: string;
  cultivo: string;
  cargo: string;
  entrada: Hora | null;
  salida: Hora | null;
  observacion: string;
  origen: OrigenHE;
}

const equipo = (u: UsuarioSesion) =>
  u.rol === "supervisor" && u.supervisor ? [where("supervisor", "==", u.supervisor)] : [];

/**
 * Horas extras de un período. Para supervisores se filtra por su equipo y luego por fecha en el
 * navegador (así no hace falta un índice compuesto adicional).
 */
export async function cargarHorasExtras(usuario: UsuarioSesion, desde: FechaISO, hasta: FechaISO): Promise<HoraExtraListado[]> {
  const restr = equipo(usuario);
  const q = restr.length
    ? query(collection(db(), COL.horasExtras), ...restr)
    : query(collection(db(), COL.horasExtras), where("fecha", ">=", desde), where("fecha", "<=", hasta));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const x = d.data() as HoraExtra<Timestamp>;
      return { ...x, id: d.id, creadoEn: x.creadoEn?.toDate?.() ?? null, actualizadoEn: undefined } as HoraExtraListado;
    })
    .filter((h) => h.fecha >= desde && h.fecha <= hasta)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.nombre.localeCompare(b.nombre, "es"));
}

const total = (d: Pick<DatosHE, "horas50" | "horas100">) => d.horas50 + d.horas100;

/**
 * Crea un registro por cada trabajador elegido (en lotes), con auditoría. "reemplaza" son las
 * sugerencias aprobadas de esos trabajadores ese día: se quitan en el mismo lote que su reemplazo.
 */
export async function crearHorasExtras(usuario: UsuarioSesion, registros: DatosHE[], reemplaza: HoraExtraListado[] = []) {
  const base = db();
  // Cada registro puede usar 2 operaciones (crear y quitar la sugerencia), más la auditoría.
  const porLote = Math.floor((MAX_OPS_LOTE - 1) / 2);
  for (let i = 0; i < registros.length; i += porLote) {
    const grupo = registros.slice(i, i + porLote);
    const quitar = reemplaza.filter((h) => grupo.some((r) => r.rut === h.rut && r.fecha === h.fecha));
    const lote = writeBatch(base);
    for (const h of quitar) lote.delete(doc(base, COL.horasExtras, h.id));
    for (const r of grupo) {
      lote.set(doc(collection(base, COL.horasExtras)), {
        ...r,
        observacion: r.observacion.trim(),
        creadoPor: usuario.uid,
        creadoPorNombre: usuario.nombre,
        creadoEn: serverTimestamp(),
        actualizadoPor: null,
        actualizadoEn: null,
      });
    }
    const horas = grupo.reduce((s, r) => s + total(r), 0);
    const fechas = [...new Set(grupo.map((r) => r.fecha))].sort();
    auditarEnLote(
      lote,
      usuario,
      "horasExtras.crear",
      `Registró ${horas.toLocaleString("es-CL")} h extra (${grupo.length} registros, ${formatearFecha(fechas[0])}${fechas.length > 1 ? ` al ${formatearFecha(fechas[fechas.length - 1])}` : ""})${quitar.length ? `; reemplazó ${quitar.length} ${quitar.length === 1 ? "sugerencia aprobada" : "sugerencias aprobadas"}` : ""}.`,
      { cantidad: grupo.length, origen: grupo[0]?.origen, reemplazadas: quitar.length },
    );
    await lote.commit();
  }
}

export async function editarHoraExtra(
  usuario: UsuarioSesion,
  h: HoraExtraListado,
  cambios: Partial<DatosHE>,
  reemplaza: HoraExtraListado[] = [],
) {
  const lote = writeBatch(db());
  for (const s of reemplaza) lote.delete(doc(db(), COL.horasExtras, s.id));
  lote.update(doc(db(), COL.horasExtras, h.id), {
    ...cambios,
    ...(cambios.observacion !== undefined ? { observacion: cambios.observacion.trim() } : {}),
    actualizadoPor: usuario.uid,
    actualizadoEn: serverTimestamp(),
  });
  const antes = `${total(h)} h`;
  const despues = `${(cambios.horas50 ?? h.horas50) + (cambios.horas100 ?? h.horas100)} h`;
  auditarEnLote(lote, usuario, "horasExtras.editar", `Editó horas extras de ${h.nombre} del ${formatearFecha(h.fecha)}: ${antes} → ${despues}${reemplaza.length ? " (reemplazó una sugerencia aprobada)" : ""}.`, {
    id: h.id,
    reemplazadas: reemplaza.length,
  });
  await lote.commit();
}

export async function eliminarHoraExtra(usuario: UsuarioSesion, h: HoraExtraListado) {
  const lote = writeBatch(db());
  lote.delete(doc(db(), COL.horasExtras, h.id));
  auditarEnLote(lote, usuario, "horasExtras.eliminar", `Eliminó ${total(h)} h extra de ${h.nombre} del ${formatearFecha(h.fecha)}.`, { id: h.id });
  await lote.commit();
}

/** Datos de un registro eliminado que se guardan en la auditoría, para poder volver a anotarlo. */
export type EliminadaHE = Pick<
  DatosHE,
  "rut" | "fecha" | "horas50" | "horas100" | "faena" | "cultivo" | "cargo" | "entrada" | "salida"
> & { id: string; nombre: string; origen: string };

/**
 * Aplica una importación de la plantilla en lotes de hasta 500 operaciones. Se elimina al final:
 * si la importación se corta antes, lo antiguo sigue guardado. Cada lote que elimina deja en la
 * auditoría los datos de lo eliminado; el resumen de la importación va en el último lote.
 */
export async function aplicarPlantilla(
  usuario: UsuarioSesion,
  nuevas: DatosHE[],
  actualizadas: { id: string; cambios: Partial<DatosHE> }[],
  detalle: string,
  alAvanzar?: (hechas: number, total: number) => void,
  extra: { eliminar?: EliminadaHE[]; tarifas?: Tarifa[]; fichas?: CambioFicha[] } = {},
) {
  const base = db();
  const eliminar = extra.eliminar ?? [];
  const fichas = extra.fichas ?? [];
  type Op = (l: ReturnType<typeof writeBatch>) => void;
  const ops: Op[] = [
    ...(extra.tarifas ?? []).map<Op>((t) => (l) => l.set(doc(base, COL.tarifas, t.rut), { ...tarifaParaGuardar(t), actualizadoEn: serverTimestamp() })),
    // Solo cambia la ficha: no se reescriben los valores de la tarifa.
    ...fichas.map<Op>((f) => (l) => l.update(doc(base, COL.tarifas, f.rut), { ficha: f.despues, actualizadoEn: serverTimestamp() })),
    ...nuevas.map<Op>((r) => (l) =>
      l.set(doc(collection(base, COL.horasExtras)), {
        ...r,
        creadoPor: usuario.uid,
        creadoPorNombre: usuario.nombre,
        creadoEn: serverTimestamp(),
        actualizadoPor: null,
        actualizadoEn: null,
      }),
    ),
    ...actualizadas.map<Op>((a) => (l) =>
      l.update(doc(base, COL.horasExtras, a.id), { ...a.cambios, actualizadoPor: usuario.uid, actualizadoEn: serverTimestamp() }),
    ),
    ...eliminar.map<Op>((e) => (l) => l.delete(doc(base, COL.horasExtras, e.id))),
  ];
  const primeraEliminada = ops.length - eliminar.length;
  // Se reservan 2 operaciones por lote: el detalle de lo eliminado y el resumen.
  const porLote = MAX_OPS_LOTE - 2;
  for (let i = 0; i < ops.length; i += porLote) {
    const lote = writeBatch(base);
    ops.slice(i, i + porLote).forEach((op) => op(lote));
    const quitadas = eliminar.slice(Math.max(0, i - primeraEliminada), Math.max(0, i + porLote - primeraEliminada));
    if (quitadas.length)
      auditarEnLote(
        lote,
        usuario,
        "horasExtras.eliminar",
        `Al importar una plantilla eliminó ${quitadas.length} ${quitadas.length === 1 ? "registro" : "registros"} de horas extras: ${quitadas
          .map((e) => `${e.nombre} ${formatearFecha(e.fecha)} (${total(e)} h)`)
          .join(", ")}.`,
        { eliminadas: quitadas },
      );
    if (i + porLote >= ops.length)
      auditarEnLote(lote, usuario, "horasExtras.crear", detalle, {
        nuevas: nuevas.length,
        actualizadas: actualizadas.length,
        eliminadas: eliminar.length,
        tarifasNuevas: extra.tarifas?.length ?? 0,
        ...(fichas.length ? { fichas } : {}),
        origen: "plantilla",
      });
    await lote.commit();
    alAvanzar?.(Math.min(i + porLote, ops.length), ops.length);
  }
}

// ---------------- Configuración (regla del 100%) ----------------

export async function cargarConfigHE(): Promise<ConfigHorasExtras> {
  const s = await getDoc(doc(db(), COL.configuracion, "horasExtras"));
  if (!s.exists()) return CONFIG_HE_DEFECTO;
  const x = s.data();
  return {
    dias100: Array.isArray(x.dias100) ? x.dias100 : CONFIG_HE_DEFECTO.dias100,
    feriados100: x.feriados100 !== false,
  };
}

export async function guardarConfigHE(usuario: UsuarioSesion, config: ConfigHorasExtras, detalle: string) {
  const lote = writeBatch(db());
  lote.set(doc(db(), COL.configuracion, "horasExtras"), config);
  auditarEnLote(lote, usuario, "configuracion.editar", detalle);
  await lote.commit();
}

// ---------------- Tarifas ----------------

/** Solo administrador y consulta pueden leerlas (las reglas lo impiden a supervisores). */
export async function cargarTarifas(): Promise<Map<string, Tarifa>> {
  const snap = await getDocs(collection(db(), COL.tarifas));
  return new Map(snap.docs.map((d) => [d.id, leerTarifa(d.data() as TarifaGuardada)]));
}

/** Tarifa de un trabajador (null si no tiene). Los supervisores no pueden leerla. */
export async function cargarTarifa(rut: string): Promise<Tarifa | null> {
  const s = await getDoc(doc(db(), COL.tarifas, rut));
  return s.exists() ? leerTarifa(s.data() as TarifaGuardada) : null;
}

export async function guardarTarifas(usuario: UsuarioSesion, tarifas: Tarifa[], detalle: string) {
  const base = db();
  for (let i = 0; i < tarifas.length; i += MAX_OPS_LOTE - 1) {
    const grupo = tarifas.slice(i, i + MAX_OPS_LOTE - 1);
    const lote = writeBatch(base);
    for (const t of grupo) lote.set(doc(base, COL.tarifas, t.rut), { ...tarifaParaGuardar(t), actualizadoEn: serverTimestamp() });
    if (i + MAX_OPS_LOTE - 1 >= tarifas.length) auditarEnLote(lote, usuario, "tarifas.editar", detalle, { cantidad: tarifas.length });
    await lote.commit();
  }
}

export async function eliminarTarifa(usuario: UsuarioSesion, t: Tarifa) {
  const lote = writeBatch(db());
  lote.delete(doc(db(), COL.tarifas, t.rut));
  auditarEnLote(lote, usuario, "tarifas.editar", `Quitó la tarifa de ${t.nombre}.`);
  await lote.commit();
}
