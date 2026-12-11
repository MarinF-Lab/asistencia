/**
 * Compara las filas del archivo con lo que ya hay en Firestore y arma el plan de escritura.
 * Módulo puro (sin Firebase) para poder probarlo.
 *
 * Clave única = RUT + fecha. Para cada clave:
 *  - Si la fila del archivo es igual a una marcación guardada → "sin cambios".
 *  - Si la completa (misma entrada y ahora trae la salida, o viceversa) → "actualizada".
 *  - Si no hay nada guardado y el archivo trae una sola fila → "nueva".
 *  - Si hay marcas distintas (en la base y/o repetidas en el archivo) → "duplicado",
 *    que se resuelve según la decisión: omitir, reemplazar o conservar ambos.
 * Así, reimportar el mismo período (o uno que se solapa) nunca duplica datos.
 */
import { idMarcacion, parsearIdMarcacion } from "@/lib/modelo/colecciones";
import type { FechaISO, Hora } from "@/lib/modelo/tipos";
import type { FilaImportada } from "./interpretar";

export type Decision = "omitir" | "reemplazar" | "conservar";

export const DESCRIPCION_DECISION: Record<Decision, string> = {
  omitir: "Omitir: deja lo que ya está guardado (si no había nada, guarda solo la primera fila).",
  reemplazar: "Reemplazar: la última fila del archivo reemplaza lo guardado para ese RUT y día.",
  conservar: "Conservar ambos: guarda todas las marcas (doble turno real), con sufijo _2, _3…",
};

/** Lo mínimo que se necesita de una marcación ya guardada. */
export interface MarcacionGuardada {
  id: string;
  rut: string;
  fecha: FechaISO;
  horaEntrada: Hora | null;
  fechaSalida: FechaISO | null;
  horaSalida: Hora | null;
}

export interface GrupoDuplicado {
  clave: string; // "RUT_AAAA-MM-DD"
  rut: string;
  nombre: string;
  fecha: FechaISO;
  guardadas: MarcacionGuardada[];
  delArchivo: FilaImportada[];
}

export type Operacion =
  | { tipo: "set"; id: string; fila: FilaImportada }
  | { tipo: "delete"; id: string };

export interface PlanImportacion {
  nuevas: FilaImportada[];
  actualizadas: { id: string; fila: FilaImportada; antes: MarcacionGuardada }[];
  sinCambios: number;
  duplicados: GrupoDuplicado[];
}

const claveDe = (rut: string, fecha: FechaISO) => `${rut}_${fecha}`;

function igual(g: MarcacionGuardada, f: FilaImportada): boolean {
  return (
    g.horaEntrada === f.horaEntrada &&
    g.horaSalida === f.horaSalida &&
    (g.fechaSalida ?? null) === (f.fechaSalida ?? null)
  );
}

/** La fila completa a la guardada: coincide en lo que la guardada tiene y agrega lo que le faltaba. */
function completa(g: MarcacionGuardada, f: FilaImportada): boolean {
  const entradaOk = g.horaEntrada === null || g.horaEntrada === f.horaEntrada;
  const salidaOk = g.horaSalida === null || g.horaSalida === f.horaSalida;
  const algoEnComun =
    (g.horaEntrada !== null && g.horaEntrada === f.horaEntrada) ||
    (g.horaSalida !== null && g.horaSalida === f.horaSalida);
  return entradaOk && salidaOk && algoEnComun;
}

function mismaMarca(a: FilaImportada, b: FilaImportada): boolean {
  return a.horaEntrada === b.horaEntrada && a.horaSalida === b.horaSalida && a.fechaSalida === b.fechaSalida;
}

export function armarPlan(filas: FilaImportada[], guardadas: MarcacionGuardada[]): PlanImportacion {
  const porClaveGuardadas = new Map<string, MarcacionGuardada[]>();
  for (const g of guardadas) {
    const k = claveDe(g.rut, g.fecha);
    porClaveGuardadas.set(k, [...(porClaveGuardadas.get(k) ?? []), g]);
  }
  const porClaveArchivo = new Map<string, FilaImportada[]>();
  for (const f of filas) {
    const k = claveDe(f.rut, f.fecha);
    const lista = porClaveArchivo.get(k) ?? [];
    // Filas idénticas repetidas en el archivo se cuentan una sola vez.
    if (!lista.some((x) => mismaMarca(x, f))) lista.push(f);
    porClaveArchivo.set(k, lista);
  }

  const plan: PlanImportacion = { nuevas: [], actualizadas: [], sinCambios: 0, duplicados: [] };

  for (const [clave, delArchivo] of porClaveArchivo) {
    const enBase = (porClaveGuardadas.get(clave) ?? []).sort(
      (a, b) => (parsearIdMarcacion(a.id)?.n ?? 1) - (parsearIdMarcacion(b.id)?.n ?? 1),
    );
    const usadas = new Set<string>();
    const restantes: FilaImportada[] = [];
    const actualizaciones: PlanImportacion["actualizadas"] = [];
    let sinCambios = 0;

    for (const f of delArchivo) {
      const ig = enBase.find((g) => !usadas.has(g.id) && igual(g, f));
      if (ig) {
        usadas.add(ig.id);
        sinCambios++;
        continue;
      }
      const comp = enBase.find((g) => !usadas.has(g.id) && completa(g, f));
      if (comp) {
        usadas.add(comp.id);
        actualizaciones.push({ id: comp.id, fila: f, antes: comp });
        continue;
      }
      restantes.push(f);
    }

    if (restantes.length === 0) {
      plan.sinCambios += sinCambios;
      plan.actualizadas.push(...actualizaciones);
    } else if (enBase.length === 0 && restantes.length === 1) {
      plan.nuevas.push(restantes[0]);
    } else {
      // Conflicto: se decide para el grupo completo (lo guardado + lo del archivo).
      const f0 = delArchivo[0];
      plan.duplicados.push({
        clave,
        rut: f0.rut,
        nombre: f0.nombre,
        fecha: f0.fecha,
        guardadas: enBase,
        delArchivo,
      });
    }
  }

  plan.nuevas.sort((a, b) => a.nombre.localeCompare(b.nombre) || a.fecha.localeCompare(b.fecha));
  plan.duplicados.sort((a, b) => a.nombre.localeCompare(b.nombre) || a.fecha.localeCompare(b.fecha));
  return plan;
}

/** Operaciones de escritura para resolver un grupo duplicado según la decisión. */
export function resolverDuplicado(g: GrupoDuplicado, decision: Decision): Operacion[] {
  const base = idMarcacion(g.rut, g.fecha);
  const ops: Operacion[] = [];
  // Filas del archivo que no están ya guardadas tal cual.
  const nuevas = g.delArchivo.filter((f) => !g.guardadas.some((x) => igual(x, f)));

  if (decision === "omitir") {
    if (g.guardadas.length === 0 && nuevas.length > 0) ops.push({ tipo: "set", id: base, fila: nuevas[0] });
    return ops;
  }

  if (decision === "reemplazar") {
    const ultima = g.delArchivo[g.delArchivo.length - 1];
    ops.push({ tipo: "set", id: base, fila: ultima });
    for (const x of g.guardadas) if (x.id !== base) ops.push({ tipo: "delete", id: x.id });
    return ops;
  }

  // conservar ambos: agrega lo nuevo con el siguiente sufijo libre.
  let n = Math.max(0, ...g.guardadas.map((x) => parsearIdMarcacion(x.id)?.n ?? 1));
  for (const f of nuevas) {
    n++;
    ops.push({ tipo: "set", id: idMarcacion(g.rut, g.fecha, n), fila: f });
  }
  return ops;
}

/** Todas las operaciones de marcaciones del plan, aplicando las decisiones de duplicados. */
export function operacionesDelPlan(
  plan: PlanImportacion,
  decisionPorDefecto: Decision,
  decisiones: Record<string, Decision> = {},
): Operacion[] {
  const ops: Operacion[] = [];
  for (const f of plan.nuevas) ops.push({ tipo: "set", id: idMarcacion(f.rut, f.fecha), fila: f });
  for (const a of plan.actualizadas) ops.push({ tipo: "set", id: a.id, fila: a.fila });
  for (const g of plan.duplicados)
    ops.push(...resolverDuplicado(g, decisiones[g.clave] ?? decisionPorDefecto));
  return ops;
}

// ---------------- Trabajadores ----------------

export interface TrabajadorGuardado {
  rut: string;
  fechaIngreso: FechaISO;
  ultimaMarcacion: FechaISO;
  activo: boolean;
  fechaBaja: FechaISO | null;
  /** La fecha de ingreso viene de la nómina o la fijó el administrador: no se adelanta. */
  fechaIngresoOficial?: boolean;
}

export interface CambioTrabajador {
  rut: string;
  nuevo: boolean;
  datos: {
    rut: string;
    codigo: string;
    nombre: string;
    especialidad: string;
    area: string;
    supervisor: string;
    turno: string | null;
    contrato: string;
    rutEmpleador: string | null;
    activo: boolean;
    fechaIngreso: FechaISO;
    fechaBaja: FechaISO | null;
    ultimaMarcacion: FechaISO;
  };
}

/**
 * Crea o actualiza trabajadores. Supervisor, área y turno se toman del registro más
 * reciente; si el archivo es más antiguo que lo guardado, solo se ajusta la fecha de ingreso
 * (salvo que sea oficial: nómina de ctrlit o corrección del administrador).
 */
export function cambiosTrabajadores(
  filas: FilaImportada[],
  guardados: Map<string, TrabajadorGuardado>,
): CambioTrabajador[] {
  const porRut = new Map<string, FilaImportada[]>();
  for (const f of filas) porRut.set(f.rut, [...(porRut.get(f.rut) ?? []), f]);

  const cambios: CambioTrabajador[] = [];
  for (const [rut, lista] of porRut) {
    const orden = [...lista].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.fila - b.fila);
    const primera = orden[0];
    const ultima = orden[orden.length - 1];
    const turnoReciente = [...orden].reverse().find((f) => f.turno)?.turno ?? null;
    const g = guardados.get(rut);

    if (!g) {
      cambios.push({
        rut,
        nuevo: true,
        datos: {
          rut,
          codigo: ultima.codigo,
          nombre: ultima.nombre,
          especialidad: ultima.especialidad,
          area: ultima.area,
          supervisor: ultima.supervisor,
          turno: turnoReciente,
          contrato: ultima.contrato,
          rutEmpleador: ultima.rutEmpleador,
          activo: true,
          fechaIngreso: primera.fecha,
          fechaBaja: null,
          ultimaMarcacion: ultima.fecha,
        },
      });
      continue;
    }

    const masReciente = ultima.fecha >= g.ultimaMarcacion;
    const fechaIngreso =
      !g.fechaIngresoOficial && primera.fecha < g.fechaIngreso ? primera.fecha : g.fechaIngreso;
    if (!masReciente && fechaIngreso === g.fechaIngreso) continue; // nada que cambiar
    cambios.push({
      rut,
      nuevo: false,
      datos: masReciente
        ? {
            rut,
            codigo: ultima.codigo,
            nombre: ultima.nombre,
            especialidad: ultima.especialidad,
            area: ultima.area,
            supervisor: ultima.supervisor,
            turno: turnoReciente,
            contrato: ultima.contrato,
            rutEmpleador: ultima.rutEmpleador,
            activo: g.activo,
            fechaIngreso,
            fechaBaja: g.fechaBaja,
            ultimaMarcacion: ultima.fecha,
          }
        : // Archivo antiguo: solo se corrige la fecha de ingreso (el resto se conserva con merge).
          ({ fechaIngreso } as CambioTrabajador["datos"]),
    });
  }
  return cambios;
}
