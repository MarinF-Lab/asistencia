"use client";

/**
 * Horarios (campo `horario` de trabajadores/{rut}) y aprobación de sugerencias.
 *
 * Al estar en el documento del trabajador valen sus mismas reglas: solo el administrador los
 * edita y cada supervisor lee los de su equipo. La importación de marcaciones usa `merge`,
 * por lo que no borra el horario.
 */
import { collection, doc, getDocs, query, serverTimestamp, where, writeBatch } from "firebase/firestore";
import type { UsuarioSesion } from "@/lib/auth/sesion";
import { auditarEnLote } from "@/lib/datos/catalogos";
import { db } from "@/lib/firebase/cliente";
import { COL, MAX_OPS_LOTE } from "@/lib/modelo/colecciones";
import { formatearFecha } from "@/lib/modelo/fechas";
import type { FechaISO } from "@/lib/modelo/tipos";
import { idSugerencia, leerHorario, type HorarioSemanal, type MarcaTurno, type TrabajadorHorario } from "./horario";
import { cargarHorasExtras, type DatosHE } from "./servicio";

const equipo = (u: UsuarioSesion) =>
  u.rol === "supervisor" && u.supervisor ? [where("supervisor", "==", u.supervisor)] : [];

export async function cargarHorarios(usuario: UsuarioSesion): Promise<TrabajadorHorario[]> {
  const snap = await getDocs(query(collection(db(), COL.trabajadores), ...equipo(usuario)));
  return snap.docs
    .map((d) => {
      const x = d.data();
      return {
        rut: d.id,
        nombre: x.nombre as string,
        supervisor: (x.supervisor ?? "") as string,
        area: (x.area ?? "") as string,
        activo: x.activo !== false,
        horario: leerHorario(x.horario),
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/** Marcaciones de un período con el turno que traía el archivo. */
export async function cargarMarcasTurno(usuario: UsuarioSesion, desde: FechaISO, hasta: FechaISO): Promise<MarcaTurno[]> {
  const snap = await getDocs(
    query(collection(db(), COL.marcaciones), ...equipo(usuario), where("fecha", ">=", desde), where("fecha", "<=", hasta)),
  );
  return snap.docs.map((d) => {
    const x = d.data();
    return {
      rut: x.rut,
      fecha: x.fecha,
      horaEntrada: x.horaEntrada ?? null,
      fechaSalida: x.fechaSalida ?? null,
      horaSalida: x.horaSalida ?? null,
      turno: x.turno ?? null,
    };
  });
}

/** Guarda (o quita, con null) el horario de varios trabajadores. Solo administrador. */
export async function guardarHorarios(
  usuario: UsuarioSesion,
  cambios: { rut: string; horario: HorarioSemanal | null }[],
  detalle: string,
) {
  const base = db();
  const porLote = MAX_OPS_LOTE - 1;
  for (let i = 0; i < cambios.length; i += porLote) {
    const grupo = cambios.slice(i, i + porLote);
    const lote = writeBatch(base);
    for (const c of grupo)
      lote.update(doc(base, COL.trabajadores, c.rut), { horario: c.horario, actualizadoEn: serverTimestamp() });
    if (i + porLote >= cambios.length) auditarEnLote(lote, usuario, "trabajador.editar", detalle, { ruts: cambios.map((c) => c.rut) });
    await lote.commit();
  }
}

/** El día recibió horas anotadas después de mostrar la sugerencia: lo anotado manda. */
export class DiaYaAnotado extends Error {}

/**
 * Guarda una sugerencia confirmada por una persona. Antes vuelve a revisar el día: si ya hay
 * horas anotadas no guarda nada. El ID fijo evita aprobarla dos veces.
 */
export async function aprobarSugerencia(usuario: UsuarioSesion, r: DatosHE) {
  const delDia = await cargarHorasExtras(usuario, r.fecha, r.fecha);
  if (delDia.some((h) => h.rut === r.rut)) throw new DiaYaAnotado();
  const base = db();
  const lote = writeBatch(base);
  lote.set(doc(base, COL.horasExtras, idSugerencia(r)), {
    ...r,
    origen: "sugerencia",
    observacion: r.observacion.trim(),
    creadoPor: usuario.uid,
    creadoPorNombre: usuario.nombre,
    creadoEn: serverTimestamp(),
    actualizadoPor: null,
    actualizadoEn: null,
  });
  auditarEnLote(
    lote,
    usuario,
    "horasExtras.crear",
    `Aprobó una sugerencia de ${(r.horas50 + r.horas100).toLocaleString("es-CL")} h extra para ${r.nombre} el ${formatearFecha(r.fecha)}.`,
    { cantidad: 1, origen: "sugerencia" },
  );
  await lote.commit();
}

/** Sugerencias ya aprobadas de esos trabajadores en un día: las reemplaza lo que se anote. */
export async function sugerenciasAprobadas(usuario: UsuarioSesion, fecha: FechaISO, ruts: string[]) {
  const delDia = await cargarHorasExtras(usuario, fecha, fecha);
  return delDia.filter((h) => h.origen === "sugerencia" && ruts.includes(h.rut));
}
