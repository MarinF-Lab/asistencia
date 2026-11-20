"use client";

/**
 * Carga desde Firestore todo lo necesario para calcular estados en un período.
 * Si el usuario es supervisor, cada consulta se filtra por su nombre de supervisor
 * (las reglas de Firestore rechazan cualquier consulta sin ese filtro).
 */
import { collection, getDocs, query, where, type QueryConstraint } from "firebase/firestore";
import { db } from "@/lib/firebase/cliente";
import type { UsuarioSesion } from "@/lib/auth/sesion";
import type { JustificacionEstado, MarcacionEstado, TrabajadorEstado } from "@/lib/estados/estados";
import { COL } from "@/lib/modelo/colecciones";
import type { FechaISO } from "@/lib/modelo/tipos";

export interface JustificacionCompleta extends JustificacionEstado {
  id: string;
  nombre: string;
  supervisor: string;
}

export interface DatosPeriodo {
  trabajadores: TrabajadorEstado[];
  marcaciones: MarcacionEstado[];
  justificaciones: JustificacionCompleta[];
  feriados: Map<FechaISO, string>;
}

function filtroEquipo(usuario: UsuarioSesion): QueryConstraint[] {
  return usuario.rol === "supervisor" && usuario.supervisor
    ? [where("supervisor", "==", usuario.supervisor)]
    : [];
}

export async function cargarPeriodo(
  usuario: UsuarioSesion,
  desde: FechaISO,
  hasta: FechaISO,
): Promise<DatosPeriodo> {
  const base = db();
  const equipo = filtroEquipo(usuario);
  const [ts, ms, js, fs] = await Promise.all([
    getDocs(query(collection(base, COL.trabajadores), ...equipo)),
    getDocs(
      query(collection(base, COL.marcaciones), ...equipo, where("fecha", ">=", desde), where("fecha", "<=", hasta)),
    ),
    getDocs(query(collection(base, COL.justificaciones), ...equipo, where("hasta", ">=", desde))),
    getDocs(collection(base, COL.feriados)),
  ]);

  return {
    trabajadores: ts.docs.map((d) => {
      const x = d.data();
      return {
        rut: d.id,
        nombre: x.nombre,
        area: x.area ?? "",
        supervisor: x.supervisor ?? "",
        fechaIngreso: x.fechaIngreso,
        fechaBaja: x.fechaBaja ?? null,
        activo: x.activo !== false,
        ultimaMarcacion: x.ultimaMarcacion ?? x.fechaIngreso,
      };
    }),
    marcaciones: ms.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        rut: x.rut,
        fecha: x.fecha,
        horaEntrada: x.horaEntrada ?? null,
        fechaSalida: x.fechaSalida ?? null,
        horaSalida: x.horaSalida ?? null,
      };
    }),
    justificaciones: js.docs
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
        };
      })
      .filter((j) => j.desde <= hasta),
    feriados: new Map(fs.docs.map((d) => [d.id, d.data().descripcion as string])),
  };
}

/** Mensaje en español para errores de Firestore al cargar datos. */
export function mensajeErrorCarga(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  const msg = (e as { message?: string })?.message ?? "";
  if (code === "failed-precondition" && msg.includes("index"))
    return "Falta crear un índice en Firestore para esta consulta. Avísale al administrador.";
  if (code === "permission-denied") return "No tienes permiso para ver estos datos.";
  if (code === "unavailable") return "Sin conexión con la base de datos. Revisa tu internet.";
  return "No se pudieron cargar los datos. Recarga la página.";
}
