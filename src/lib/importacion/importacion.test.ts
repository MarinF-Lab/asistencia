import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { utils, write } from "xlsx";
import { FormatoNoReconocido, interpretarFilas, type FilaImportada } from "./interpretar";
import { leerLibro } from "./leer";
import {
  armarPlan,
  cambiosTrabajadores,
  operacionesDelPlan,
  resolverDuplicado,
  type MarcacionGuardada,
} from "./plan";

const ENC1 = ["Código", "RUT", "Nombre", "Primer Apellido", "Segundo Apellido", "Especialidad", "Área", "Contrato", "Supervisor", "Turno", "Entrada", null, "Salida", null, "RUT Empleador", "Dentro de Recinto(Entrada)", "Dentro de Recinto(Salida)"];
const ENC2 = [null, null, null, null, null, null, null, null, null, null, "Fecha", "Hora", "Fecha", "Hora", null, null, null];

function fila(rut: string, fe: string, he: string, fs: string, hs: string, extra: Partial<{ nombre: string; sup: string; turno: string }> = {}) {
  return ["297", rut, extra.nombre ?? "ANDRES FRANCISCO", "MUÑOZ", "LILLO", "OPERADOR DE RIEGO", "FUNDO COPIHUE", "INDEFINIDO", extra.sup ?? "LUIS ARTURO MONTECINOS POBLETE", extra.turno ?? "08:00-16:30", fe, he, fs, hs, "84.833.100-7", "Sin coordenadas", "Sin coordenadas"];
}

/** Simula el texto UTF-16 mal decodificado: un \0 después de cada carácter. */
const conNulos = (s: string) => [...s].map((c) => c + "\u0000").join("");

describe("interpretarFilas", () => {
  it("lee el formato de dos filas de encabezado y arma el nombre completo", () => {
    const r = interpretarFilas([ENC1, ENC2, fila("18.426.111-1", "02/11/2026", "06:14:04", "02/11/2026", "14:01:24")]);
    expect(r.errores).toEqual([]);
    expect(r.filas).toHaveLength(1);
    expect(r.filas[0]).toMatchObject({
      fila: 3,
      rut: "18426111-1",
      nombre: "ANDRES FRANCISCO MUÑOZ LILLO",
      fecha: "2026-11-02",
      horaEntrada: "06:14:04",
      fechaSalida: "2026-11-02",
      horaSalida: "14:01:24",
      turno: "08:00-16:30",
    });
    expect(r.desde).toBe("2026-11-02");
  });

  it("limpia caracteres nulos, espacios duros y '-'", () => {
    const f = fila(conNulos("18.426.111-1"), conNulos("20/11/2026"), conNulos("07:02:37"), "-", "-", {
      nombre: " ANDRES  FRANCISCO ",
      turno: "-",
    });
    const r = interpretarFilas([ENC1.map((c) => (c ? conNulos(c) : c)), ENC2, f]);
    expect(r.errores).toEqual([]);
    expect(r.filas[0]).toMatchObject({
      rut: "18426111-1",
      nombre: "ANDRES FRANCISCO MUÑOZ LILLO",
      horaEntrada: "07:02:37",
      horaSalida: null,
      fechaSalida: null,
      turno: null,
    });
  });

  it("usa la fecha de salida cuando falta la entrada", () => {
    const r = interpretarFilas([ENC1, ENC2, fila("18.426.111-1", "-", "-", "05/11/2026", "14:00:00")]);
    expect(r.filas[0]).toMatchObject({ fecha: "2026-11-05", horaEntrada: null, horaSalida: "14:00:00" });
  });

  it("reporta filas con errores sin detener la importación e ignora filas vacías", () => {
    const r = interpretarFilas([
      ENC1,
      ENC2,
      fila("", "02/11/2026", "06:00:00", "02/11/2026", "14:00:00"),
      fila("18.426.111-1", "31/02/2026", "06:00:00", "-", "-"),
      fila("18.426.111-1", "-", "-", "-", "-"),
      [null, "", " ", null],
      fila("18.426.111-1", "03/11/2026", "06:00:00", "03/11/2026", "14:00:00"),
    ]);
    expect(r.filas).toHaveLength(1);
    expect(r.vacias).toBe(1);
    expect(r.errores.map((e) => [e.fila, e.motivo])).toEqual([
      [3, "Fila sin RUT"],
      [4, 'Fecha de entrada inválida: "31/02/2026"'],
      [5, "La fila no tiene marca de entrada ni de salida"],
    ]);
  });

  it("acepta turno nocturno (salida al día siguiente) y advierte DV incorrecto", () => {
    const r = interpretarFilas([ENC1, ENC2, fila("18.426.111-2", "09/11/2026", "22:00:00", "10/11/2026", "06:00:00")]);
    expect(r.filas[0]).toMatchObject({ fecha: "2026-11-09", fechaSalida: "2026-11-10" });
    expect(r.filas[0].advertencias).toEqual(["El dígito verificador del RUT no cuadra"]);
  });

  it("rechaza archivos con otro formato", () => {
    expect(() => interpretarFilas([["Hola", "mundo"], [1, 2]])).toThrow(FormatoNoReconocido);
  });

  it("lee un .xlsx y un .csv generados con SheetJS", () => {
    const filas = [ENC1, ENC2, fila("17.717.808-K", "02/11/2026", "07:58:00", "02/11/2026", "17:30:00")];
    const libro = utils.book_new();
    utils.book_append_sheet(libro, utils.aoa_to_sheet(filas), "Asistencia");
    const xlsx = write(libro, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const csv = new TextEncoder().encode(utils.sheet_to_csv(libro.Sheets.Asistencia));
    for (const [datos, nombre] of [[xlsx, "a.xlsx"], [csv, "a.csv"]] as const) {
      const r = interpretarFilas(leerLibro(datos, nombre));
      expect(r.filas[0]).toMatchObject({ rut: "17717808-K", fecha: "2026-11-02", horaSalida: "17:30:00" });
    }
  });
});

// ---------------- Plan ----------------

function fi(rut: string, fecha: string, he: string | null, hs: string | null, n = 3): FilaImportada {
  return {
    fila: n, rut, codigo: "1", nombre: `T ${rut}`, especialidad: "", area: "FUNDO", contrato: "OBRA",
    supervisor: "SUP A", turno: null, fecha, horaEntrada: he, fechaSalida: hs ? fecha : null, horaSalida: hs,
    rutEmpleador: null, dentroRecintoEntrada: null, dentroRecintoSalida: null, advertencias: [],
  };
}
function gu(id: string, he: string | null, hs: string | null): MarcacionGuardada {
  const [rut, fecha] = id.split("_");
  return { id, rut, fecha, horaEntrada: he, fechaSalida: hs ? fecha : null, horaSalida: hs };
}

describe("armarPlan", () => {
  it("clasifica nuevas, sin cambios y actualizadas (reimportar no duplica)", () => {
    const plan = armarPlan(
      [
        fi("1-9", "2026-11-02", "08:00:00", "17:00:00"), // igual a lo guardado
        fi("1-9", "2026-11-03", "08:00:00", "17:00:00"), // completa la salida faltante
        fi("1-9", "2026-11-04", "08:00:00", null), // nueva
      ],
      [gu("1-9_2026-11-02", "08:00:00", "17:00:00"), gu("1-9_2026-11-03", "08:00:00", null)],
    );
    expect(plan.sinCambios).toBe(1);
    expect(plan.actualizadas.map((a) => a.id)).toEqual(["1-9_2026-11-03"]);
    expect(plan.nuevas.map((f) => f.fecha)).toEqual(["2026-11-04"]);
    expect(plan.duplicados).toEqual([]);
  });

  it("filas idénticas repetidas en el archivo cuentan una vez", () => {
    const f = fi("1-9", "2026-11-02", "08:00:00", "17:00:00");
    const plan = armarPlan([f, { ...f, fila: 9 }], []);
    expect(plan.nuevas).toHaveLength(1);
    expect(plan.duplicados).toHaveLength(0);
  });

  it("detecta duplicados dentro del archivo y contra la base", () => {
    const plan = armarPlan(
      [
        fi("1-9", "2026-11-12", "06:00:00", "14:00:00", 3),
        fi("1-9", "2026-11-12", "15:00:00", "22:00:00", 4), // doble turno en el archivo
        fi("2-7", "2026-11-12", "09:00:00", "18:00:00"), // distinta a la guardada
      ],
      [gu("2-7_2026-11-12", "08:00:00", "17:00:00")],
    );
    expect(plan.duplicados.map((d) => d.clave).sort()).toEqual(["1-9_2026-11-12", "2-7_2026-11-12"]);
  });

  it("resuelve duplicados según la decisión", () => {
    const g = armarPlan(
      [fi("1-9", "2026-11-12", "06:00:00", "14:00:00"), fi("1-9", "2026-11-12", "15:00:00", "22:00:00", 4)],
      [],
    ).duplicados[0];
    expect(resolverDuplicado(g, "omitir").map((o) => o.id)).toEqual(["1-9_2026-11-12"]);
    const reemp = resolverDuplicado(g, "reemplazar");
    expect(reemp).toHaveLength(1);
    expect(reemp[0].tipo === "set" && reemp[0].fila.horaEntrada).toBe("15:00:00");
    expect(resolverDuplicado(g, "conservar").map((o) => o.id)).toEqual(["1-9_2026-11-12", "1-9_2026-11-12_2"]);

    const g2 = armarPlan(
      [fi("2-7", "2026-11-12", "09:00:00", "18:00:00")],
      [gu("2-7_2026-11-12", "08:00:00", "17:00:00"), gu("2-7_2026-11-12_2", "19:00:00", "23:00:00")],
    ).duplicados[0];
    expect(resolverDuplicado(g2, "omitir")).toEqual([]);
    expect(resolverDuplicado(g2, "reemplazar").map((o) => `${o.tipo} ${o.id}`)).toEqual([
      "set 2-7_2026-11-12",
      "delete 2-7_2026-11-12_2",
    ]);
    expect(resolverDuplicado(g2, "conservar").map((o) => o.id)).toEqual(["2-7_2026-11-12_3"]);
  });

  it("aplica decisiones por grupo sobre la decisión por defecto", () => {
    const plan = armarPlan(
      [fi("1-9", "2026-11-12", "06:00:00", "14:00:00"), fi("1-9", "2026-11-12", "15:00:00", "22:00:00", 4)],
      [],
    );
    expect(operacionesDelPlan(plan, "omitir")).toHaveLength(1);
    expect(operacionesDelPlan(plan, "omitir", { "1-9_2026-11-12": "conservar" })).toHaveLength(2);
  });
});

describe("cambiosTrabajadores", () => {
  it("crea trabajadores con fecha de ingreso = primera marcación y datos de la más reciente", () => {
    const filas = [
      { ...fi("1-9", "2026-11-03", "08:00:00", null), supervisor: "SUP NUEVO", turno: "08:00-16:30" },
      { ...fi("1-9", "2026-11-01", "08:00:00", null), supervisor: "SUP VIEJO", turno: "07:00-15:00" },
    ];
    const [c] = cambiosTrabajadores(filas, new Map());
    expect(c.nuevo).toBe(true);
    expect(c.datos).toMatchObject({ fechaIngreso: "2026-11-01", ultimaMarcacion: "2026-11-03", supervisor: "SUP NUEVO", turno: "08:00-16:30", activo: true });
  });

  it("un archivo antiguo no pisa supervisor/área, solo adelanta la fecha de ingreso", () => {
    const guardados = new Map([["1-9", { rut: "1-9", fechaIngreso: "2026-11-05", ultimaMarcacion: "2026-11-20", activo: true, fechaBaja: null }]]);
    const [c] = cambiosTrabajadores([fi("1-9", "2026-10-28", "08:00:00", null)], guardados);
    expect(c.datos).toEqual({ fechaIngreso: "2026-10-28" });
    expect(cambiosTrabajadores([fi("1-9", "2026-11-10", "08:00:00", null)], guardados)).toEqual([]);
  });
});

// Prueba con el archivo real del sistema, si existe en Descargas (no se versiona: tiene datos personales).
const REAL = process.env.ARCHIVO_ASISTENCIA ?? join(homedir(), "Downloads", "Asistencia_20-11-2026.xls");
describe.skipIf(!existsSync(REAL))("archivo real del control de acceso", () => {
  it("lee las 643 marcaciones de 49 trabajadores del 02/11 al 20/11/2026", () => {
    const r = interpretarFilas(leerLibro(readFileSync(REAL), REAL));
    expect(r.errores).toEqual([]);
    expect(r.filas).toHaveLength(643);
    expect(new Set(r.filas.map((f) => f.rut)).size).toBe(49);
    expect([r.desde, r.hasta]).toEqual(["2026-11-02", "2026-11-20"]);
    const plan = armarPlan(r.filas, []);
    // Un RUT tiene dos marcas distintas el 12/11 → 1 grupo duplicado; el resto son nuevas.
    expect(plan.duplicados.map((d) => d.clave)).toEqual(["12728863-1_2026-11-12"]);
    expect(plan.nuevas).toHaveLength(641);
    // Reimportar exactamente lo mismo no genera cambios.
    const guardadas = operacionesDelPlan(plan, "conservar").flatMap((o) =>
      o.tipo === "set" ? [{ id: o.id, rut: o.fila.rut, fecha: o.fila.fecha, horaEntrada: o.fila.horaEntrada, fechaSalida: o.fila.fechaSalida, horaSalida: o.fila.horaSalida }] : [],
    );
    const otraVez = armarPlan(r.filas, guardadas);
    expect([otraVez.nuevas.length, otraVez.actualizadas.length, otraVez.duplicados.length, otraVez.sinCambios]).toEqual([0, 0, 0, 643]);
  });
});
