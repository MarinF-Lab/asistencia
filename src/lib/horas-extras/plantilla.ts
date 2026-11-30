/**
 * Importación de la hoja BASE de la plantilla de horas extras. Módulo puro (sin Firebase).
 *
 * Columnas: FECHA | FICHA | NOMBRE | FAENA | CULTIVO | VALOR 50% | VALOR 100% | HOR 50% | HOR 100% |
 *           TOTAL HOR | TOTAL 50% | TOTAL 100% | SUMA TOTAL | ENTRADA | SALIDA | CARGO
 *
 * Cada fila se asocia a un trabajador por FICHA (usando las tarifas) o, si no hay ficha, por
 * NOMBRE (todas sus palabras deben aparecer, en orden, en el nombre completo del trabajador).
 * Clave de un registro = RUT + fecha + faena + cultivo: reimportar no duplica.
 */
import { parsearFecha, parsearHora } from "@/lib/modelo/fechas";
import { limpiarTexto } from "@/lib/modelo/texto";
import type { FechaISO, Hora } from "@/lib/modelo/tipos";
import { claveDia } from "./horario";
import { completarValores, leerNumero, validarHoras, type Tarifa } from "./modelo";

export interface TrabajadorRef {
  rut: string;
  nombre: string;
  supervisor: string;
  area: string;
}

export interface FilaHE {
  fila: number;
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
}

export interface ErrorFilaHE {
  fila: number;
  nombre: string;
  ficha: string;
  /** Día de la fila; null si la fecha no se pudo leer. */
  fecha: FechaISO | null;
  motivo: string;
}

const palabras = (s: string) =>
  limpiarTexto(s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean);

/** ¿Todas las palabras de `corto` aparecen, en el mismo orden, en `completo`? */
export function nombreCalza(corto: string, completo: string): boolean {
  const a = palabras(corto);
  const b = palabras(completo);
  if (!a.length) return false;
  let j = 0;
  for (const p of b) if (p === a[j]) j++;
  return j === a.length;
}

/** Hora flexible: "14:00", "14/00", "14.00", "7" o fracción de día de Excel. */
export function leerHoraFlexible(valor: unknown): Hora | null {
  if (typeof valor === "number") return parsearHora(valor);
  const t = limpiarTexto(valor).replace(/[/.h]/gi, ":");
  if (!t) return null;
  return parsearHora(/^\d{1,2}$/.test(t) ? `${t}:00` : t);
}

export const claveHE = (r: { rut: string; fecha: string; faena: string; cultivo: string }) =>
  `${r.rut}|${r.fecha}|${r.faena.toUpperCase()}|${r.cultivo.toUpperCase()}`;

export function interpretarBase(
  celdas: unknown[][],
  ctx: { trabajadores: TrabajadorRef[]; tarifas: Tarifa[] },
): {
  filas: FilaHE[];
  errores: ErrorFilaHE[];
  desde: FechaISO | null;
  hasta: FechaISO | null;
  /** Tarifas para trabajadores que no tenían, tomadas del valor hora de la plantilla. */
  tarifasPropuestas: Tarifa[];
} {
  const enc = celdas.findIndex((r) => {
    const a = palabras(String(r?.[0] ?? "")).join(" ");
    const b = palabras(String(r?.[1] ?? "")).join(" ");
    return a === "FECHA" && b === "FICHA";
  });
  if (enc < 0) throw new Error("No se encontró la hoja BASE (columnas FECHA y FICHA).");

  const porRut = new Map(ctx.trabajadores.map((t) => [t.rut, t]));
  const tarifaDe = new Map(ctx.tarifas.map((t) => [t.rut, t]));
  const porFicha = new Map(ctx.tarifas.filter((t) => t.ficha).map((t) => [t.ficha.trim(), porRut.get(t.rut)]));

  const filas: FilaHE[] = [];
  const errores: ErrorFilaHE[] = [];
  const tarifasPropuestas = new Map<string, Tarifa>();
  let desde: FechaISO | null = null;
  let hasta: FechaISO | null = null;

  for (let i = enc + 1; i < celdas.length; i++) {
    const r = celdas[i] ?? [];
    if (r.every((c) => c === "" || c === null || c === undefined)) continue;
    const numFila = i + 1;
    const ficha = limpiarTexto(r[1]);
    const nombreCorto = limpiarTexto(r[2]);
    const fecha = parsearFecha(r[0]);
    const err = (motivo: string) => errores.push({ fila: numFila, nombre: nombreCorto, ficha, fecha, motivo });

    if (!fecha) {
      err(`Fecha inválida: "${limpiarTexto(r[0])}"`);
      continue;
    }

    // Valor hora que trae la fila (VALOR 50% / VALOR 100%), para confirmar a la persona.
    const v50 = typeof r[5] === "number" && r[5] > 0 ? r[5] : null;
    const v100 = typeof r[6] === "number" && r[6] > 0 ? r[6] : null;
    const cerca = (valor: number | null, tarifa: number, margen: number) => valor === null || Math.abs(tarifa - valor) <= margen;
    /** La tarifa guardada coincide con los valores de la fila (±$3 al 50% y ±$4 al 100%), o no hay con qué comparar. */
    const tarifaCalza = (rut: string) => {
      const t = tarifaDe.get(rut);
      return !t || (cerca(v50, t.valor50, 3) && cerca(v100, t.valor100, 4));
    };

    // 1) por ficha, solo si el nombre de la fila también calza con esa persona
    let t: TrabajadorRef | undefined;
    const porLaFicha = ficha ? porFicha.get(ficha) : undefined;
    if (porLaFicha && (!nombreCorto || nombreCalza(nombreCorto, porLaFicha.nombre))) t = porLaFicha;

    // 2) por nombre; si hay varios, se usa el valor hora de la fila para elegir
    if (!t && nombreCorto) {
      const candidatos = ctx.trabajadores.filter((x) => nombreCalza(nombreCorto, x.nombre));
      // Se descarta a quien tiene una tarifa distinta al valor de la fila (quien no tiene tarifa sigue en carrera).
      const compatibles = candidatos.filter((x) => tarifaCalza(x.rut));
      if (candidatos.length === 1) t = candidatos[0];
      else if (compatibles.length === 1) t = compatibles[0];
      else if (candidatos.length > 1) {
        err(`"${nombreCorto}" coincide con ${candidatos.length} trabajadores y el valor hora no permite distinguirlos; agrega su ficha en Trabajadores → Tarifas`);
        continue;
      }
    }
    if (!t) {
      err(ficha ? `Ficha ${ficha} sin trabajador (no está en la asistencia ni en Tarifas)` : "Trabajador no encontrado en la asistencia");
      continue;
    }
    if (!tarifaCalza(t.rut)) {
      const tarifa = tarifaDe.get(t.rut)!;
      const p = (x: number) => `$${Math.round(x).toLocaleString("es-CL")}`;
      const deFila = [v50 !== null && `50%: ${p(v50)}`, v100 !== null && `100%: ${p(v100)}`].filter(Boolean).join(", ");
      err(
        `El valor hora de la fila (${deFila}) no coincide con la tarifa de ${t.nombre} (50%: ${p(tarifa.valor50)}, 100%: ${p(tarifa.valor100)}): podría ser otra persona`,
      );
      continue;
    }
    const valores = completarValores(v50, v100);
    if (!tarifaDe.has(t.rut) && valores && !tarifasPropuestas.has(t.rut))
      tarifasPropuestas.set(t.rut, { rut: t.rut, nombre: t.nombre, ficha, ...valores });

    const horas50 = leerNumero(r[7]);
    const horas100 = leerNumero(r[8]);
    const problema = validarHoras(horas50, horas100);
    if (problema) {
      err(problema);
      continue;
    }

    filas.push({
      fila: numFila,
      rut: t.rut,
      nombre: t.nombre,
      supervisor: t.supervisor,
      area: t.area,
      fecha,
      horas50,
      horas100,
      faena: limpiarTexto(r[3]).toUpperCase(),
      cultivo: limpiarTexto(r[4]).toUpperCase(),
      cargo: limpiarTexto(r[15]).toUpperCase(),
      entrada: leerHoraFlexible(r[13]),
      salida: leerHoraFlexible(r[14]),
    });
    if (!desde || fecha < desde) desde = fecha;
    if (!hasta || fecha > hasta) hasta = fecha;
  }
  return { filas: agruparRepetidas(filas), errores, desde, hasta, tarifasPropuestas: [...tarifasPropuestas.values()] };
}

/** Filas repetidas (mismo trabajador, día, faena y cultivo) se suman en un solo registro. */
function agruparRepetidas(filas: FilaHE[]): FilaHE[] {
  const m = new Map<string, FilaHE>();
  for (const f of filas) {
    const k = claveHE(f);
    const prev = m.get(k);
    if (prev) {
      prev.horas50 += f.horas50;
      prev.horas100 += f.horas100;
      prev.entrada = prev.entrada ?? f.entrada;
      prev.salida = f.salida ?? prev.salida;
    } else m.set(k, { ...f });
  }
  return [...m.values()];
}

export interface HEGuardada {
  id: string;
  origen?: string;
  rut: string;
  nombre?: string;
  fecha: FechaISO;
  faena: string;
  cultivo: string;
  horas50: number;
  horas100: number;
  cargo: string;
  entrada: Hora | null;
  salida: Hora | null;
}

/** Registro importado antes desde una plantilla que no viene en el archivo actual. */
export interface Sobrante {
  registro: HEGuardada;
  /**
   * Conservarlo podría pagar dos veces lo mismo, así que hay que decidir:
   * - "mismoDia": ese trabajador ya tiene ese día en el archivo, con otra faena o cultivo.
   * - "otraPersona": las mismas horas están en el archivo a nombre de alguien con nombre parecido.
   */
  posibleDoble: "mismoDia" | "otraPersona" | null;
  /** El archivo trae una fila con error que podría ser la de este registro. */
  conError: boolean;
}

/** ¿Los dos nombres comparten al menos dos palabras? (p. ej. "JUAN ZÁRATE X" y "JUAN ZÁRATE Y") */
function nombresParecidos(a: string, b: string): boolean {
  const deB = new Set(palabras(b));
  return [...new Set(palabras(a))].filter((p) => deB.has(p)).length >= 2;
}

/**
 * Compara con lo guardado: nuevas, actualizadas (cambian horas/cargo/horario), sin cambios y
 * sobrantes: registros importados antes desde una plantilla, dentro del mismo período, que no
 * vienen en el archivo. Que no vengan no significa que estén mal (puede ser otra planilla o una
 * fila con error), por lo que los sobrantes nunca se eliminan solos: decide la persona que
 * importa. Los registros ingresados a mano nunca son sobrantes.
 *
 * Lo anotado manda: si un día de la plantilla tenía horas aprobadas desde una sugerencia, estas
 * quedan en `reemplazadas` (se quitan para no pagar dos veces el mismo día).
 */
export function planPlantilla(
  filas: FilaHE[],
  guardadas: HEGuardada[],
  errores: Pick<ErrorFilaHE, "nombre" | "fecha">[] = [],
) {
  const enArchivo = new Set(filas.map(claveHE));
  const diasArchivo = new Set(filas.map(claveDia));
  const sobrantes = guardadas
    .filter((g) => g.origen === "plantilla" && !enArchivo.has(claveHE(g)))
    .map<Sobrante>((g) => {
      const enOtraPersona = () =>
        filas.some(
          (f) =>
            f.rut !== g.rut &&
            claveHE({ ...f, rut: g.rut }) === claveHE(g) &&
            f.horas50 === g.horas50 &&
            f.horas100 === g.horas100 &&
            nombresParecidos(f.nombre, g.nombre ?? ""),
        );
      return {
        registro: g,
        posibleDoble: diasArchivo.has(claveDia(g)) ? "mismoDia" : enOtraPersona() ? "otraPersona" : null,
        conError: errores.some((e) => (!e.fecha || e.fecha === g.fecha) && nombreCalza(e.nombre, g.nombre ?? "")),
      };
    });
  const reemplazadas = guardadas.filter((g) => g.origen === "sugerencia" && diasArchivo.has(claveDia(g)));
  const porClave = new Map(guardadas.filter((g) => g.origen !== "sugerencia").map((g) => [claveHE(g), g]));
  const nuevas: FilaHE[] = [];
  const actualizadas: { id: string; antes: HEGuardada; fila: FilaHE }[] = [];
  let sinCambios = 0;
  for (const f of filas) {
    const g = porClave.get(claveHE(f));
    if (!g) nuevas.push(f);
    else if (
      g.horas50 === f.horas50 &&
      g.horas100 === f.horas100 &&
      g.cargo === f.cargo &&
      (g.entrada ?? null) === f.entrada &&
      (g.salida ?? null) === f.salida
    )
      sinCambios++;
    else actualizadas.push({ id: g.id, antes: g, fila: f });
  }
  return { nuevas, actualizadas, sinCambios, sobrantes, reemplazadas };
}
