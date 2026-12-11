/**
 * Importación de la nómina de trabajadores de ctrlit (exportTrab). Módulo puro: no depende de
 * SheetJS ni de Firebase. Las columnas se ubican por su encabezado, no por su posición, y las
 * que no se usan se ignoran.
 */
import { parsearFecha } from "@/lib/modelo/fechas";
import { normalizarRut, rutValido } from "@/lib/modelo/rut";
import { limpiarTexto, textoONulo } from "@/lib/modelo/texto";
import type { FechaISO } from "@/lib/modelo/tipos";
import { FormatoNoReconocido, type ErrorFila } from "./interpretar";

export interface FichaImportada {
  fila: number;
  rut: string;
  nombre: string;
  nombres: string;
  primerApellido: string;
  segundoApellido: string;
  fechaIngreso: FechaISO | null;
  especialidad: string;
  tipoCosto: string;
  supervisor: string;
  area: string;
  email: string;
  estadoCivil: string;
  sexo: string;
  fechaNacimiento: FechaISO | null;
  domicilio: string;
  comuna: string;
  advertencias: string[];
}

export interface ResultadoNomina {
  fichas: FichaImportada[];
  errores: ErrorFila[];
  vacias: number;
}

type Campo =
  | "fechaIngreso"
  | "especialidad"
  | "tipoCosto"
  | "supervisor"
  | "area"
  | "rut"
  | "nombres"
  | "primerApellido"
  | "segundoApellido"
  | "email"
  | "estadoCivil"
  | "sexo"
  | "fechaNacimiento"
  | "domicilio"
  | "comuna";

/** Encabezados aceptados (normalizados: minúsculas, sin tildes ni puntuación). */
const ENCABEZADOS: Record<Campo, string[]> = {
  fechaIngreso: ["fecha ingreso", "fecha de ingreso"],
  especialidad: ["especialidad"],
  tipoCosto: ["tipo de costo", "tipo costo"],
  supervisor: ["supervisor"],
  area: ["area"],
  rut: ["rut"],
  nombres: ["nombre", "nombres"],
  primerApellido: ["primer apellido", "apellido paterno"],
  segundoApellido: ["segundo apellido", "apellido materno"],
  email: ["email de contacto", "email", "correo", "correo electronico"],
  estadoCivil: ["estado civil"],
  sexo: ["sexo", "genero"],
  fechaNacimiento: ["fecha nacimiento", "fecha de nacimiento"],
  domicilio: ["domicilio", "direccion"],
  comuna: ["comuna"],
};

const normal = (v: unknown) =>
  limpiarTexto(v)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/ {2,}/g, " ")
    .trim();

/** Fila de encabezado de la nómina: tiene "RUT" y "Fecha Ingreso" (o "Primer Apellido"), sin "Entrada". */
function buscarEncabezado(celdas: unknown[][]): { fila: number; columnas: Partial<Record<Campo, number>> } | null {
  const limite = Math.min(celdas.length, 15);
  for (let i = 0; i < limite; i++) {
    const r = (celdas[i] ?? []).map(normal);
    if (!r.includes("rut") || r.some((c) => c.startsWith("entrada"))) continue;
    const columnas: Partial<Record<Campo, number>> = {};
    for (const [campo, nombres] of Object.entries(ENCABEZADOS) as [Campo, string[]][]) {
      const idx = r.findIndex((c) => nombres.includes(c));
      if (idx >= 0) columnas[campo] = idx;
    }
    if (columnas.fechaIngreso !== undefined || columnas.primerApellido !== undefined) return { fila: i, columnas };
  }
  return null;
}

/** true si la matriz parece la nómina de trabajadores (y no el reporte de asistencia). */
export function esNominaTrabajadores(celdas: unknown[][]): boolean {
  return buscarEncabezado(celdas) !== null;
}

export function interpretarNomina(celdas: unknown[][]): ResultadoNomina {
  const enc = buscarEncabezado(celdas);
  if (!enc) {
    throw new FormatoNoReconocido(
      "No se encontró el encabezado de la nómina (columnas RUT, Nombre, Fecha Ingreso…).",
    );
  }
  const c = enc.columnas;
  if (c.nombres === undefined) throw new FormatoNoReconocido("Falta la columna Nombre en la nómina.");

  const fichas: FichaImportada[] = [];
  const errores: ErrorFila[] = [];
  let vacias = 0;
  const vistos = new Set<string>();
  const celda = (r: unknown[], campo: Campo) => (c[campo] === undefined ? null : r[c[campo]!]);
  const texto = (r: unknown[], campo: Campo) => limpiarTexto(celda(r, campo));

  for (let i = enc.fila + 1; i < celdas.length; i++) {
    const r = celdas[i] ?? [];
    const numFila = i + 1;
    if (r.every((x) => textoONulo(x) === null)) {
      vacias++;
      continue;
    }
    const rutTexto = texto(r, "rut");
    const rut = normalizarRut(rutTexto);
    const nombres = texto(r, "nombres").toUpperCase();
    const primerApellido = texto(r, "primerApellido").toUpperCase();
    const segundoApellido = texto(r, "segundoApellido").toUpperCase();
    const nombre = [nombres, primerApellido, segundoApellido].filter(Boolean).join(" ");
    const err = (motivo: string) => errores.push({ fila: numFila, rut: rutTexto, nombre, motivo });

    if (!rut) {
      err(rutTexto ? `RUT inválido: "${rutTexto}"` : "Fila sin RUT");
      continue;
    }
    if (!nombre) {
      err("Fila sin nombre");
      continue;
    }
    if (vistos.has(rut)) {
      err("RUT repetido en el archivo (se usa la primera fila)");
      continue;
    }

    const ingresoTexto = textoONulo(celda(r, "fechaIngreso"));
    const fechaIngreso = parsearFecha(celda(r, "fechaIngreso"));
    if (ingresoTexto && !fechaIngreso) {
      err(`Fecha de ingreso inválida: "${ingresoTexto}"`);
      continue;
    }
    const advertencias: string[] = [];
    if (!rutValido(rut)) advertencias.push("El dígito verificador del RUT no cuadra");
    const nacimientoTexto = textoONulo(celda(r, "fechaNacimiento"));
    const fechaNacimiento = parsearFecha(celda(r, "fechaNacimiento"));
    if (nacimientoTexto && !fechaNacimiento) advertencias.push("Fecha de nacimiento ilegible (se deja en blanco)");

    vistos.add(rut);
    fichas.push({
      fila: numFila,
      rut,
      nombre,
      nombres,
      primerApellido,
      segundoApellido,
      fechaIngreso,
      especialidad: texto(r, "especialidad"),
      tipoCosto: texto(r, "tipoCosto"),
      supervisor: texto(r, "supervisor").toUpperCase(),
      area: texto(r, "area"),
      email: texto(r, "email").toLowerCase(),
      estadoCivil: texto(r, "estadoCivil"),
      sexo: texto(r, "sexo"),
      fechaNacimiento,
      domicilio: texto(r, "domicilio"),
      comuna: texto(r, "comuna"),
      advertencias,
    });
  }
  return { fichas, errores, vacias };
}

// ---------------- Cambios a guardar ----------------

/** Campos de la ficha que se actualizan desde la nómina, con su nombre para mostrar. */
export const CAMPOS_FICHA = {
  nombre: "Nombre",
  fechaIngreso: "Fecha de ingreso",
  especialidad: "Especialidad",
  tipoCosto: "Tipo de costo",
  supervisor: "Supervisor",
  area: "Área",
  email: "Email",
  estadoCivil: "Estado civil",
  sexo: "Sexo",
  fechaNacimiento: "Fecha de nacimiento",
  domicilio: "Domicilio",
  comuna: "Comuna",
} as const;
type CampoFicha = keyof typeof CAMPOS_FICHA;

export interface CambioFicha {
  rut: string;
  nombre: string;
  nuevo: boolean;
  /** Campos que cambian: valor anterior → nuevo (vacío en los nuevos). */
  diferencias: { campo: string; antes: string; despues: string }[];
  datos: Record<string, unknown>;
}

const AUXILIARES = ["nombres", "primerApellido", "segundoApellido"] as const;

/**
 * Compara la nómina con lo guardado. El área se toma de la planilla (si no viene, un trabajador nuevo
 * queda sin área hasta la próxima importación de asistencias). Los que no vienen en el archivo no se
 * tocan. Un valor vacío en el archivo no borra el guardado.
 */
export function cambiosNomina(fichas: FichaImportada[], guardados: Map<string, Record<string, unknown>>): {
  cambios: CambioFicha[];
  sinCambios: number;
  sinFechaIngreso: FichaImportada[];
} {
  const cambios: CambioFicha[] = [];
  const sinFechaIngreso: FichaImportada[] = [];
  let sinCambios = 0;

  for (const f of fichas) {
    const g = guardados.get(f.rut);
    if (!g) {
      if (!f.fechaIngreso) {
        sinFechaIngreso.push(f);
        continue;
      }
      const datos = {
        rut: f.rut,
        codigo: "",
        turno: null,
        contrato: "",
        rutEmpleador: null,
        activo: true,
        fechaBaja: null,
        ultimaMarcacion: f.fechaIngreso,
        fechaIngresoOficial: true,
        ...Object.fromEntries(AUXILIARES.map((k) => [k, f[k]])),
        ...Object.fromEntries((Object.keys(CAMPOS_FICHA) as CampoFicha[]).map((k) => [k, f[k]])),
      };
      cambios.push({ rut: f.rut, nombre: f.nombre, nuevo: true, diferencias: [], datos });
      continue;
    }

    const datos: Record<string, unknown> = {};
    const diferencias: CambioFicha["diferencias"] = [];
    for (const k of Object.keys(CAMPOS_FICHA) as CampoFicha[]) {
      const nuevo = f[k];
      if (nuevo === null || nuevo === "") continue; // vacío en el archivo: se conserva lo guardado
      const antes = (g[k] as string | null | undefined) ?? "";
      if (antes === nuevo) continue;
      datos[k] = nuevo;
      diferencias.push({ campo: CAMPOS_FICHA[k], antes, despues: nuevo });
    }
    if (f.fechaIngreso && g.fechaIngresoOficial !== true) datos.fechaIngresoOficial = true;
    for (const k of AUXILIARES) if (f[k] && g[k] !== f[k]) datos[k] = f[k];

    if (Object.keys(datos).length === 0) {
      sinCambios++;
      continue;
    }
    cambios.push({ rut: f.rut, nombre: f.nombre, nuevo: false, diferencias, datos });
  }
  return { cambios, sinCambios, sinFechaIngreso };
}
