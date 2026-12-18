import { describe, expect, it } from "vitest";
import { calcularPeriodo, type TrabajadorEstado } from "@/lib/estados/estados";
import {
  describirFiltrosControl,
  describirIngreso,
  FILTROS_VACIOS,
  filtrarControl,
  opcionesFiltros,
  pasaIngreso,
  tieneProblemas,
} from "./filtros";

const t = (rut: string, sup: string, area: string, fechaIngreso = "2026-11-01"): TrabajadorEstado => ({
  rut, nombre: `N ${rut}`, area, supervisor: sup, fechaIngreso, fechaBaja: null, activo: true, ultimaMarcacion: "2026-11-20",
});
const dia = (rut: string, fecha: string) => ({ rut, fecha, horaEntrada: "08:00:00", fechaSalida: fecha, horaSalida: "17:00:00" });
// 1-9 marca bien toda la semana; 2-7 olvida la salida el lunes y falta el resto; 3-5 ingresa el miércoles.
const filas = calcularPeriodo({
  desde: "2026-11-02",
  hasta: "2026-11-06",
  hoy: "2026-11-20",
  trabajadores: [t("1-9", "SUP A", "FUNDO"), t("2-7", "SUP B", "TRANSVERSAL"), t("3-5", "SUP A", "FUNDO", "2026-11-04")],
  marcaciones: [
    ...["02", "03", "04", "05", "06"].map((d) => dia("1-9", `2026-11-${d}`)),
    { rut: "2-7", fecha: "2026-11-02", horaEntrada: "08:00:00", fechaSalida: null, horaSalida: null },
    ...["04", "05", "06"].map((d) => dia("3-5", `2026-11-${d}`)),
  ],
  justificaciones: [],
  feriados: new Map(),
});
const ruts = (f: Partial<typeof FILTROS_VACIOS>) => filtrarControl(filas, { ...FILTROS_VACIOS, ...f }).map((x) => x.trabajador.rut);

describe("filtrarControl", () => {
  it("sin filtros muestra a todos", () => {
    expect(ruts({})).toEqual(["1-9", "2-7", "3-5"]);
  });
  it("filtra por personal, supervisor, área y búsqueda", () => {
    expect(ruts({ ruts: ["2-7"] })).toEqual(["2-7"]);
    expect(ruts({ supervisores: ["SUP A"] })).toEqual(["1-9", "3-5"]);
    expect(ruts({ areas: ["TRANSVERSAL"] })).toEqual(["2-7"]);
    expect(ruts({ busqueda: "n 3" })).toEqual(["3-5"]);
  });
  it("filtra por fecha de ingreso", () => {
    expect(ruts({ ingresoDesde: "2026-11-02" })).toEqual(["3-5"]);
    expect(ruts({ ingresoHasta: "2026-11-01" })).toEqual(["1-9", "2-7"]);
  });
  it("solo con problemas: faltas de marcación o ausencias (antes del ingreso no cuenta)", () => {
    expect(ruts({ soloProblemas: true })).toEqual(["2-7"]);
  });
});

describe("ayudas", () => {
  it("pasaIngreso respeta los extremos y los vacíos no limitan", () => {
    expect(pasaIngreso("2026-11-01", "", "")).toBe(true);
    expect(pasaIngreso("2026-11-01", "2026-11-01", "2026-11-30")).toBe(true);
    expect(pasaIngreso("2026-10-31", "2026-11-01", "")).toBe(false);
    expect(pasaIngreso("2026-12-01", "", "2026-11-30")).toBe(false);
  });
  it("tieneProblemas no cuenta lo justificado", () => {
    const tot = (x: object) => ({ totales: { Presente: 0, "Falta entrada": 0, "Falta salida": 0, Ausente: 0, Justificado: 0, ...x } });
    expect(tieneProblemas(tot({ Presente: 20, Justificado: 2 }))).toBe(false);
    expect(tieneProblemas(tot({ "Falta entrada": 1 }))).toBe(true);
  });
  it("describe los filtros para la exportación", () => {
    expect(describirIngreso("2026-11-01", "")).toBe("Ingreso: desde 01/11/2026");
    expect(describirIngreso("", "")).toBeNull();
    expect(
      describirFiltrosControl({ ...FILTROS_VACIOS, ruts: ["1-9"], areas: ["FUNDO"], soloProblemas: true }, 1),
    ).toEqual(["Personal seleccionado: 1 trabajadores", "Área: FUNDO", "Solo trabajadores con faltas de marcación o ausencias"]);
  });
  it("opciones sin repetidos y ordenadas", () => {
    const o = opcionesFiltros(filas.map((f) => f.trabajador));
    expect(o).toEqual({ supervisores: ["SUP A", "SUP B"], areas: ["FUNDO", "TRANSVERSAL"] });
  });
});
