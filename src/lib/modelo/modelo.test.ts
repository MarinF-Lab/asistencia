import { describe, expect, it } from "vitest";
import { idMarcacion, parsearIdMarcacion, slug } from "./colecciones";
import {
  diaCorto,
  formatearFecha,
  hoyISO,
  parsearFecha,
  parsearHora,
  rangoFechas,
  sumarDias,
} from "./fechas";
import { calcularDv, formatearRut, normalizarRut, rutValido } from "./rut";
import { FERIADOS_CHILE } from "./semilla";
import { limpiarTexto, textoONulo } from "./texto";

describe("limpiarTexto", () => {
  it("elimina caracteres nulos del UTF-16 mal decodificado", () => {
    expect(limpiarTexto("M\u0000U\u0000Ñ\u0000O\u0000Z\u0000")).toBe("MUÑOZ");
  });
  it("convierte espacios duros y colapsa espacios", () => {
    expect(limpiarTexto("  JUAN  PEREZ  \t")).toBe("JUAN PEREZ");
  });
  it("quita caracteres de control", () => {
    expect(limpiarTexto("ABC\u0007\u001FDEF﻿")).toBe("ABCDEF");
  });
  it("trata null/undefined como vacío y '-' como nulo", () => {
    expect(limpiarTexto(null)).toBe("");
    expect(textoONulo(" - ")).toBeNull();
    expect(textoONulo("08:00-16:30")).toBe("08:00-16:30");
  });
});

describe("RUT", () => {
  it("normaliza con puntos, espacios y k minúscula", () => {
    expect(normalizarRut("18.426.111-1")).toBe("18426111-1");
    expect(normalizarRut(" 17.717.808-k ")).toBe("17717808-K");
    expect(normalizarRut("1\u00007\u0000717808K")).toBe("17717808-K");
    expect(normalizarRut("-")).toBe("");
  });
  it("valida el dígito verificador", () => {
    expect(calcularDv("18426111")).toBe("1");
    expect(rutValido("17.717.808-K")).toBe(true);
    expect(rutValido("17.717.808-1")).toBe(false);
  });
  it("formatea con puntos", () => {
    expect(formatearRut("18426111-1")).toBe("18.426.111-1");
    expect(formatearRut("5126663-3")).toBe("5.126.663-3");
  });
});

describe("fechas y horas", () => {
  it("parsea dd/mm/aaaa a ISO y rechaza fechas inválidas", () => {
    expect(parsearFecha("02/11/2026")).toBe("2026-11-02");
    expect(parsearFecha("2/1/2026")).toBe("2026-01-02");
    expect(parsearFecha("31/02/2026")).toBeNull();
    expect(parsearFecha("-")).toBeNull();
    expect(parsearFecha("2026-11-20")).toBe("2026-11-20");
  });
  it("parsea series de Excel", () => {
    expect(parsearFecha(46328)).toBe("2026-11-02");
    expect(parsearHora(0.5)).toBe("12:00:00");
  });
  it("parsea horas en texto", () => {
    expect(parsearHora("06:14:04")).toBe("06:14:04");
    expect(parsearHora("6:14")).toBe("06:14:00");
    expect(parsearHora("-")).toBeNull();
    expect(parsearHora("25:00:00")).toBeNull();
  });
  it("formatea y calcula días", () => {
    expect(formatearFecha("2026-11-02")).toBe("02/11/2026");
    expect(diaCorto("2026-11-01")).toBe("Dom");
    expect(diaCorto("2026-11-02")).toBe("Lun");
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(rangoFechas("2026-11-01", "2026-11-03")).toEqual([
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
    ]);
  });
  it("hoy usa la zona horaria de Chile", () => {
    // 2026-11-21 02:00 UTC = 2026-11-20 23:00 en Santiago (verano, UTC-3)
    expect(hoyISO(new Date("2026-11-21T02:00:00Z"))).toBe("2026-11-20");
  });
});

describe("IDs", () => {
  it("arma y separa IDs de marcación", () => {
    expect(idMarcacion("18426111-1", "2026-11-02")).toBe("18426111-1_2026-11-02");
    expect(idMarcacion("18426111-1", "2026-11-02", 2)).toBe("18426111-1_2026-11-02_2");
    expect(parsearIdMarcacion("17717808-K_2026-11-02_2")).toEqual({
      rut: "17717808-K",
      fecha: "2026-11-02",
      n: 2,
    });
    expect(parsearIdMarcacion("basura")).toBeNull();
  });
  it("genera slugs sin tildes", () => {
    expect(slug("Licencia médica")).toBe("licencia-medica");
    expect(slug("Capacitación")).toBe("capacitacion");
  });
});

describe("semilla de feriados", () => {
  it("no tiene fechas repetidas y todas son válidas", () => {
    const fechas = FERIADOS_CHILE.map((f) => f.fecha);
    expect(new Set(fechas).size).toBe(fechas.length);
    fechas.forEach((f) => expect(parsearFecha(f)).toBe(f));
  });
});
