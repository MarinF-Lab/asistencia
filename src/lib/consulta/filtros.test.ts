import { describe, expect, it } from "vitest";
import { calcularPeriodo, type TrabajadorEstado } from "@/lib/estados/estados";
import { armarConsulta, describirIngreso, opcionesFiltros, pasaIngreso, tieneProblemas } from "./filtros";

const t = (rut: string, sup: string, area: string): TrabajadorEstado => ({
  rut, nombre: `N ${rut}`, area, supervisor: sup, fechaIngreso: "2026-11-01", fechaBaja: null, activo: true, ultimaMarcacion: "2026-11-20",
});
const filas = calcularPeriodo({
  desde: "2026-11-02",
  hasta: "2026-11-06",
  hoy: "2026-11-20",
  trabajadores: [t("1-9", "SUP A", "FUNDO"), t("2-7", "SUP B", "TRANSVERSAL")],
  marcaciones: [
    { rut: "1-9", fecha: "2026-11-02", horaEntrada: "08:00:00", fechaSalida: "2026-11-02", horaSalida: "16:30:00" },
    { rut: "1-9", fecha: "2026-11-03", horaEntrada: "08:00:00", fechaSalida: "2026-11-03", horaSalida: "17:00:00" },
    { rut: "2-7", fecha: "2026-11-02", horaEntrada: "08:00:00", fechaSalida: null, horaSalida: null },
  ],
  justificaciones: [{ rut: "2-7", desde: "2026-11-04", hasta: "2026-11-04", tipo: "Vacaciones", observacion: "Feriado legal" }],
  feriados: new Map(),
});
const base = { supervisores: [], areas: [], estados: [], ruts: [], desde: "2026-11-02", hasta: "2026-11-06" };

describe("armarConsulta", () => {
  it("una fila por trabajador y día con subtotal de horas", () => {
    const g = armarConsulta(filas, base);
    expect(g.map((x) => [x.trabajador.rut, x.filas.length, x.minutos])).toEqual([
      ["1-9", 5, 8 * 60 + 30 + 9 * 60], // 8:30 + 9:00
      ["2-7", 5, 0],
    ]);
    const j = g[1].filas.find((f) => f.fecha === "2026-11-04")!;
    expect([j.estado, j.justificacion, j.observacion, j.dia]).toEqual(["Justificado", "Vacaciones", "Feriado legal", "Mié"]);
  });

  it("filtra por supervisor, área, estado, trabajador y rango", () => {
    expect(armarConsulta(filas, { ...base, supervisores: ["SUP B"] }).map((g) => g.trabajador.rut)).toEqual(["2-7"]);
    expect(armarConsulta(filas, { ...base, areas: ["FUNDO"] }).map((g) => g.trabajador.rut)).toEqual(["1-9"]);
    const aus = armarConsulta(filas, { ...base, estados: ["Ausente"] });
    expect(aus.flatMap((g) => g.filas.map((f) => `${f.rut} ${f.fecha}`))).toEqual([
      "1-9 2026-11-04", "1-9 2026-11-05", "1-9 2026-11-06", "2-7 2026-11-03", "2-7 2026-11-05", "2-7 2026-11-06",
    ]);
    expect(armarConsulta(filas, { ...base, ruts: ["1-9"], desde: "2026-11-03", hasta: "2026-11-03" })[0].filas).toHaveLength(1);
  });

  it("opciones de filtros sin repetidos y ordenadas", () => {
    const o = opcionesFiltros(filas.map((f) => f.trabajador));
    expect(o.supervisores).toEqual(["SUP A", "SUP B"]);
    expect(o.areas).toEqual(["FUNDO", "TRANSVERSAL"]);
  });
});

describe("filtro por fecha de ingreso", () => {
  it("respeta los extremos y los vacíos no limitan", () => {
    expect(pasaIngreso("2026-11-01", "", "")).toBe(true);
    expect(pasaIngreso("2026-11-01", "2026-11-01", "2026-11-30")).toBe(true);
    expect(pasaIngreso("2026-10-31", "2026-11-01", "")).toBe(false);
    expect(pasaIngreso("2026-12-01", "", "2026-11-30")).toBe(false);
  });

  it("filtra la consulta y se describe para la exportación", () => {
    const base = { supervisores: [], areas: [], estados: [], ruts: [], desde: "2026-11-02", hasta: "2026-11-06" };
    expect(armarConsulta(filas, { ...base, ingresoDesde: "2026-11-02" })).toEqual([]);
    expect(armarConsulta(filas, { ...base, ingresoHasta: "2026-11-01" }).length).toBeGreaterThan(0);
    expect(describirIngreso("2026-11-01", "")).toBe("Ingreso: desde 01/11/2026");
    expect(describirIngreso("", "")).toBeNull();
  });
});

describe("solo con problemas", () => {
  const conTotales = (t: Partial<Record<string, number>>) =>
    ({ totales: { Presente: 0, "Falta entrada": 0, "Falta salida": 0, Ausente: 0, Justificado: 0, ...t } }) as Parameters<typeof tieneProblemas>[0];
  it("solo cuenta faltas de marcación y ausencias; lo justificado está bien", () => {
    expect(tieneProblemas(conTotales({ Presente: 20, Justificado: 2 }))).toBe(false);
    expect(tieneProblemas(conTotales({ Presente: 20, "Falta salida": 1 }))).toBe(true);
    expect(tieneProblemas(conTotales({ "Falta entrada": 1 }))).toBe(true);
    expect(tieneProblemas(conTotales({ Ausente: 3 }))).toBe(true);
  });
});
