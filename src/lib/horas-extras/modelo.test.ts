import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { read, utils } from "xlsx";
import {
  completarValores,
  leerPesos,
  leerTarifa,
  leerTarifasPlantilla,
  montoHE,
  planTarifas,
  recargoSugerido,
  tarifaParaGuardar,
  validarHoras,
  validarTarifa,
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
  // Valores a propósito distintos de × 1,5 y × 2: el pago usa cada uno tal como viene.
  const t = { rut: "1-9", nombre: "X", ficha: "49", valor50: 5000, valor100: 9000 };
  it("usa directamente el valor 50% y el valor 100%", () => {
    expect(montoHE({ horas50: 2, horas100: 0 }, t)).toBe(10000);
    expect(montoHE({ horas50: 0, horas100: 7 }, t)).toBe(63000);
    expect(montoHE({ horas50: 1.5, horas100: 1 }, t)).toBe(16500);
    expect(montoHE({ horas50: 1, horas100: 1 }, undefined)).toBeNull();
  });
  it("al guardar y volver a leer, conserva los dos valores", () => {
    const guardada = tarifaParaGuardar(t);
    expect(guardada.ordinaria).toBeGreaterThan(0); // la exigen las reglas de Firestore
    expect(leerTarifa(guardada)).toEqual(t);
  });
  it("las tarifas antiguas (solo ordinaria) dan los mismos valores que F y G", () => {
    expect(leerTarifa({ rut: "1-9", nombre: "X", ficha: "1", ordinaria: 2558.48 })).toEqual({
      rut: "1-9", nombre: "X", ficha: "1", valor50: 3837.72, valor100: 5116.96,
    });
  });
  it("si la fila de BASE trae un solo valor, calcula el otro", () => {
    expect(completarValores(5000, 9000)).toEqual({ valor50: 5000, valor100: 9000 });
    expect(completarValores(3837.72, null)).toEqual({ valor50: 3837.72, valor100: 5116.96 });
    expect(completarValores(null, 5116.96)).toEqual({ valor50: 3837.72, valor100: 5116.96 });
    expect(completarValores(null, null)).toBeNull();
  });
  it("exige los dos valores y que el de 100% no sea menor", () => {
    expect(validarTarifa(5000, 9000)).toBeNull();
    expect(validarTarifa(5000, 0)).toMatch(/50% y al 100%/);
    expect(validarTarifa(0, 9000)).toMatch(/50% y al 100%/);
    expect(validarTarifa(9000, 5000)).toMatch(/no puede ser menor/);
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
    const exacta = { rut: "1-9", nombre: "X", ficha: "227", valor50: 5751.96, valor100: 7669.28 };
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
    expect(r.tarifas).toEqual([{ rut: "18426111-1", nombre: "ANDRÉS FRANCISCO MUÑOZ LILLO", ficha: "49", valor50: 5752, valor100: 7669 }]);
    expect(r.sinCoincidencia).toEqual([{ ficha: "999", nombre: "NADIE DESCONOCIDO" }]);
  });

  it("toma las columnas F y G, no la ordinaria, y avisa si falta alguna", () => {
    const r = leerTarifasPlantilla(
      [
        ["Ficha", "Nombres", "Apellidos", "Fecha Ingreso", "Ordinaria", "HHEE 50%", "HHEE 100%"],
        [1, "ANA", "SOTO", "", 1000, 1700, 2500],
        [2, "LUIS", "ROJAS", "", "", 1700, 2500],
        [3, "EVA", "DIAZ", "", 1000, "", 2500],
      ],
      [{ rut: "a", nombre: "ANA SOTO" }, { rut: "b", nombre: "LUIS ROJAS" }, { rut: "c", nombre: "EVA DIAZ" }],
    );
    expect(r.tarifas.map((x) => [x.rut, x.valor50, x.valor100])).toEqual([["a", 1700, 2500], ["b", 1700, 2500]]);
    expect(r.sinValor).toEqual([{ ficha: "3", nombre: "EVA DIAZ" }]);
  });
});

describe("planTarifas", () => {
  const t = (rut: string, ficha: string, valor50 = 3000, valor100 = 4000) => ({ rut, nombre: `PERSONA ${rut}`, ficha, valor50, valor100 });
  const mapa = (...xs: ReturnType<typeof t>[]) => new Map(xs.map((x) => [x.rut, x]));

  it("actualiza solo la ficha, agrega a quien no tiene tarifa y deja igual al resto", () => {
    const guardadas = mapa(t("a", "1104"), t("b", ""), t("c", "49"), t("no-viene", "7"));
    const p = planTarifas([t("a", "55"), t("b", "1101"), t("c", "49"), t("d", "60")], guardadas);
    expect(p.fichas.map((f) => [f.rut, f.antes, f.despues])).toEqual([["a", "1104", "55"], ["b", "", "1101"]]);
    expect(p.nuevas.map((x) => x.rut)).toEqual(["d"]);
    expect([p.dudosas, p.valoresDistintos]).toEqual([[], []]);
    expect([...p.vigentes.values()].map((x) => [x.rut, x.ficha])).toEqual([["a", "55"], ["b", "1101"], ["c", "49"], ["no-viene", "7"], ["d", "60"]]);
    expect(guardadas.get("a")!.ficha).toBe("1104"); // no modifica lo recibido
  });

  it("nunca cambia el valor guardado: lo informa, y la ficha igual se actualiza", () => {
    const p = planTarifas([t("a", "55", 3500, 4500), t("b", "2", 3000, 4001)], mapa(t("a", "1104"), t("b", "2")));
    expect(p.fichas.map((f) => f.rut)).toEqual(["a"]);
    expect(p.valoresDistintos.map((v) => [v.guardada.rut, v.guardada.valor50, v.archivo.valor50])).toEqual([["a", 3000, 3500], ["b", 3000, 3000]]);
    expect(p.vigentes.get("a")).toEqual(t("a", "55"));
  });

  it("no toca fichas dudosas: dos fichas para una persona o una ficha para dos", () => {
    const guardadas = mapa(t("a", "1"), t("b", "2"), t("c", "3"), t("e", "5"));
    const p = planTarifas([t("a", "10"), t("a", "11"), t("b", "20"), t("c", "20"), t("d", "20"), t("e", "50"), t("e", "50")], guardadas);
    expect(p.dudosas.map((x) => x.rut)).toEqual(["a", "b", "c", "d"]);
    expect(p.fichas.map((f) => f.rut)).toEqual(["e"]); // repetida, pero con la misma ficha
    expect(p.nuevas).toEqual([]);
    expect(["a", "b", "c"].map((r) => p.vigentes.get(r)!.ficha)).toEqual(["1", "2", "3"]);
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
