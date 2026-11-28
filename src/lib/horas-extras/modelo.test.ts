import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { read, utils } from "xlsx";
import {
  leerPesos,
  leerTarifasPlantilla,
  montoHE,
  recargoSugerido,
  validarHoras,
  valor100,
  valor50,
} from "./modelo";

const feriados = new Set(["2026-12-08"]);

describe("recargoSugerido", () => {
  it("domingo y feriado al 100%, resto al 50% (configuración por defecto)", () => {
    expect(recargoSugerido("2026-11-22", feriados)).toBe(100); // domingo
    expect(recargoSugerido("2026-12-08", feriados)).toBe(100); // feriado (martes)
    expect(recargoSugerido("2026-11-21", feriados)).toBe(50); // sábado
    expect(recargoSugerido("2026-11-23", feriados)).toBe(50); // lunes
  });
  it("respeta la configuración", () => {
    expect(recargoSugerido("2026-11-21", feriados, { dias100: [0, 6], feriados100: true })).toBe(100);
    expect(recargoSugerido("2026-12-08", feriados, { dias100: [0], feriados100: false })).toBe(50);
  });
});

describe("montos", () => {
  const t = { rut: "1-9", nombre: "X", ficha: "49", ordinaria: 3835 };
  it("50% = ordinaria × 1,5 y 100% = ordinaria × 2 (como la plantilla)", () => {
    expect(valor50(t)).toBe(5753); // la plantilla muestra 5.752 (truncado)
    expect(valor100(t)).toBe(7670);
    expect(montoHE({ horas50: 2, horas100: 0 }, t)).toBe(11505);
    expect(montoHE({ horas50: 0, horas100: 7 }, t)).toBe(53690);
    expect(montoHE({ horas50: 1, horas100: 1 }, undefined)).toBeNull();
  });
  it("lee montos escritos de varias formas", () => {
    expect(leerPesos("3,835")).toBe(3835);
    expect(leerPesos(" $ 3.835 ")).toBe(3835);
    expect(leerPesos(3835)).toBe(3835);
    expect(leerPesos(3834.64)).toBe(3834.64); // decimales reales de la plantilla
    expect(leerPesos("3834,64")).toBe(3834.64);
    expect(leerPesos("3834.64")).toBe(3834.64);
    expect(leerPesos("1.234.567")).toBe(1234567);
    expect(leerPesos("$ 2.558")).toBe(2558);
  });
  it("con la tarifa exacta, los montos calzan con la plantilla (2 h al 50% = $11.504)", () => {
    const exacta = { rut: "1-9", nombre: "X", ficha: "227", ordinaria: 3834.64 };
    expect(valor50(exacta)).toBe(5752); // la plantilla muestra 5.752
    expect(valor100(exacta)).toBe(7669); // y 7.669
    expect(montoHE({ horas50: 2, horas100: 0 }, exacta)).toBe(11504);
  });
});

describe("validarHoras", () => {
  it("acepta medias horas y rechaza valores inválidos", () => {
    expect(validarHoras(1.5, 0)).toBeNull();
    expect(validarHoras(0, 0)).toMatch(/media hora/);
    expect(validarHoras(-1, 2)).toMatch(/negativas/);
    expect(validarHoras(1.25, 0)).toMatch(/medias horas/);
    expect(validarHoras(10, 7)).toMatch(/16/);
  });
});

describe("leerTarifasPlantilla", () => {
  it("asocia por nombre completo, sin importar tildes ni espacios", () => {
    const celdas = [
      ["Ficha", "Nombres", "Apellidos", "Fecha Ingreso", "Ordinaria", "HHEE 50%", "HHEE 100%"],
      ["49", "ANDRES FRANCISCO ", "MUÑOZ LILLO", "04-07-2022", "3,835", "5,752", "7,669"],
      ["999", "NADIE", "DESCONOCIDO", "", "1,000", "", ""],
    ];
    const r = leerTarifasPlantilla(celdas, [{ rut: "18426111-1", nombre: "ANDRÉS FRANCISCO MUÑOZ LILLO" }]);
    expect(r.tarifas).toEqual([{ rut: "18426111-1", nombre: "ANDRÉS FRANCISCO MUÑOZ LILLO", ficha: "49", ordinaria: 3835 }]);
    expect(r.sinCoincidencia).toEqual([{ ficha: "999", nombre: "NADIE DESCONOCIDO" }]);
  });
});

const PLANTILLA = join(homedir(), "Downloads", "PLANTILLA HORAS EXTRAS NOVIEMBRE 2026.xlsx");
const ASIST = join(homedir(), "Downloads", "Asistencia_20-11-2026.xls");
describe.skipIf(!existsSync(PLANTILLA) || !existsSync(ASIST))("plantilla real", () => {
  it("las tarifas de VALOR HORA calzan con los trabajadores de la asistencia", async () => {
    const { interpretarFilas } = await import("@/lib/importacion/interpretar");
    const { leerLibro } = await import("@/lib/importacion/leer");
    const filas = interpretarFilas(leerLibro(readFileSync(ASIST), ASIST)).filas;
    const trabajadores = [...new Map(filas.map((f) => [f.rut, { rut: f.rut, nombre: f.nombre }])).values()];
    const hoja = read(readFileSync(PLANTILLA)).Sheets["VALOR HORA"];
    const celdas = utils.sheet_to_json<unknown[]>(hoja, { header: 1, raw: true, defval: "" });
    const r = leerTarifasPlantilla(celdas, trabajadores);
    // Al menos 40 de las 49 tarifas deben encontrar a su trabajador por nombre.
    expect(r.tarifas.length).toBeGreaterThanOrEqual(40);
    console.info(`Tarifas asociadas: ${r.tarifas.length}; sin coincidencia: ${r.sinCoincidencia.map((s) => s.nombre).join(" | ")}`);
  });
});
