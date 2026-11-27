import { describe, expect, it } from "vitest";
import { enlaceCtrlit, rangoSugerido } from "./ctrlit";

describe("enlaceCtrlit", () => {
  it("arma el enlace con las fechas y todas las áreas", () => {
    const url = new URL(enlaceCtrlit("2026-11-21", "2026-11-27", "45161"));
    expect(url.origin + url.pathname).toBe("https://app.ctrlit.cl/ctrl/csv/csvasistencia/45161");
    const p = Object.fromEntries(url.searchParams);
    expect(p).toMatchObject({
      desde: "date.struct",
      desde_day: "21",
      desde_month: "11",
      desde_year: "2026",
      hasta_day: "27",
      hasta_month: "11",
      hasta_year: "2026",
      area: "",
      art22: "todos",
      dentroRecinto: "todos",
    });
  });
  it("no pone ceros a la izquierda en día y mes (igual que ctrlit)", () => {
    const p = new URL(enlaceCtrlit("2026-01-05", "2026-02-03", "1")).searchParams;
    expect([p.get("desde_day"), p.get("desde_month"), p.get("hasta_day"), p.get("hasta_month")]).toEqual(["5", "1", "3", "2"]);
  });
});

describe("rangoSugerido", () => {
  it("desde el último día importado (incluido) hasta hoy", () => {
    expect(rangoSugerido("2026-11-20", "2026-11-27")).toEqual({ desde: "2026-11-20", hasta: "2026-11-27" });
  });
  it("sin datos previos, desde el día 1 del mes", () => {
    expect(rangoSugerido(null, "2026-11-27")).toEqual({ desde: "2026-11-01", hasta: "2026-11-27" });
  });
  it("como máximo 62 días hacia atrás", () => {
    expect(rangoSugerido("2026-01-01", "2026-11-27").desde).toBe("2026-09-26");
  });
});
