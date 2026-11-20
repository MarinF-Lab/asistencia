import { describe, expect, it } from "vitest";
import {
  calcularPeriodo,
  estadoDelDia,
  formatearHoras,
  minutosTrabajados,
  type MarcacionEstado,
  type TrabajadorEstado,
} from "./estados";

const HOY = "2026-11-20"; // viernes
const m = (fecha: string, e: string | null, s: string | null, fs?: string): MarcacionEstado => ({
  rut: "1-9",
  fecha,
  horaEntrada: e,
  horaSalida: s,
  fechaSalida: s ? (fs ?? fecha) : null,
});
const dia = (fecha: string, marcas: MarcacionEstado[] = [], extra: Partial<Parameters<typeof estadoDelDia>[0]> = {}) =>
  estadoDelDia({ fecha, hoy: HOY, marcas, feriado: null, justificaciones: [], inicioLaboral: "2026-01-01", finLaboral: null, ...extra });

describe("estadoDelDia", () => {
  it("Presente con entrada y salida, con horas trabajadas", () => {
    const d = dia("2026-11-02", [m("2026-11-02", "07:58:00", "17:30:00")]);
    expect(d.estado).toBe("Presente");
    expect(formatearHoras(d.minutos)).toBe("9:32");
  });

  it("En turno si falta la salida hoy; Falta salida si es un día anterior", () => {
    expect(dia(HOY, [m(HOY, "07:00:00", null)]).estado).toBe("En turno");
    expect(dia("2026-11-19", [m("2026-11-19", "07:00:00", null)]).estado).toBe("Falta salida");
  });

  it("Falta entrada si solo hay salida", () => {
    expect(dia("2026-11-19", [m("2026-11-19", null, "17:00:00")]).estado).toBe("Falta entrada");
  });

  it("Libre en fin de semana y feriado sin marcación; Ausente en día hábil", () => {
    expect(dia("2026-11-01").estado).toBe("Libre"); // domingo
    expect(dia("2026-11-07").estado).toBe("Libre"); // sábado
    expect(dia("2026-12-08", [], { hoy: "2026-12-31", feriado: "Inmaculada Concepción" }).estado).toBe("Libre");
    expect(dia("2026-11-05").estado).toBe("Ausente"); // jueves
  });

  it("si hay marcación en sábado, domingo o feriado se evalúa normalmente", () => {
    expect(dia("2026-11-07", [m("2026-11-07", "06:39:00", "14:08:00")]).estado).toBe("Presente");
    expect(dia("2026-11-08", [m("2026-11-08", "06:00:00", null)]).estado).toBe("Falta salida");
  });

  it("varias marcas: primera entrada y última salida; si alguna está completa es Presente", () => {
    const d = dia("2026-11-12", [
      m("2026-11-12", "18:34:00", "16:55:00", "2026-11-13"),
      m("2026-11-12", "06:50:00", "16:23:00"),
    ]);
    expect(d.estado).toBe("Presente");
    expect([d.entrada, d.salida, d.fechaSalida]).toEqual(["06:50:00", "16:55:00", "2026-11-13"]);
    const d2 = dia("2026-11-12", [m("2026-11-12", "06:50:00", null), m("2026-11-12", null, "15:00:00")]);
    expect(d2.estado).toBe("Presente");
  });

  it("Justificado solo reemplaza Ausente / Falta entrada / Falta salida", () => {
    const j = [{ rut: "1-9", desde: "2026-11-03", hasta: "2026-11-06", tipo: "Licencia médica", observacion: "Reposo" }];
    const aus = dia("2026-11-05", [], { justificaciones: j });
    expect([aus.estado, aus.estadoOriginal, aus.justificacion?.tipo]).toEqual(["Justificado", "Ausente", "Licencia médica"]);
    expect(dia("2026-11-04", [m("2026-11-04", "07:00:00", null)], { justificaciones: j }).estado).toBe("Justificado");
    expect(dia("2026-11-03", [m("2026-11-03", "07:00:00", "15:00:00")], { justificaciones: j }).estado).toBe("Presente");
    expect(dia("2026-11-07", [], { justificaciones: j }).estado).toBe("Libre");
    expect(dia("2026-11-09", [], { justificaciones: j }).estado).toBe("Ausente"); // fuera del rango
  });

  it("nunca Ausente antes del ingreso ni después de la baja; sin estado en días futuros", () => {
    expect(dia("2026-11-03", [], { inicioLaboral: "2026-11-10" }).estado).toBeNull();
    expect(dia("2026-11-01", [], { inicioLaboral: "2026-11-10" }).estado).toBe("Libre"); // domingo
    expect(dia("2026-11-13", [], { finLaboral: "2026-11-12" }).estado).toBeNull();
    expect(dia("2026-11-23").estado).toBeNull();
    // pero si hay marca, se evalúa igual
    expect(dia("2026-11-03", [m("2026-11-03", "07:00:00", "15:00:00")], { inicioLaboral: "2026-11-10" }).estado).toBe("Presente");
  });
});

describe("minutosTrabajados", () => {
  it("usa la fecha de salida (turno nocturno)", () => {
    expect(minutosTrabajados("2026-11-09", "22:00:00", "2026-11-10", "06:00:00")).toBe(480);
  });
  it("si falta la fecha de salida y la salida es menor, suma 24 h", () => {
    expect(minutosTrabajados("2026-11-09", "22:00:00", null, "06:00:00")).toBe(480);
  });
});

describe("calcularPeriodo", () => {
  const t = (rut: string, extra: Partial<TrabajadorEstado> = {}): TrabajadorEstado => ({
    rut, nombre: `T ${rut}`, area: "A", supervisor: "S", fechaIngreso: "2026-11-02", fechaBaja: null, activo: true, ultimaMarcacion: "2026-11-20", ...extra,
  });

  it("arma la grilla con totales y omite a quien no trabajaba en el período", () => {
    const filas = calcularPeriodo({
      desde: "2026-11-01",
      hasta: "2026-11-30",
      hoy: HOY,
      trabajadores: [t("1-9"), t("2-7", { fechaIngreso: "2026-12-05" }), t("3-5", { activo: false, ultimaMarcacion: "2026-10-15" })],
      marcaciones: [m("2026-11-02", "07:00:00", "15:00:00"), m("2026-11-03", "07:00:00", null)],
      justificaciones: [{ rut: "1-9", desde: "2026-11-04", hasta: "2026-11-04", tipo: "Vacaciones", observacion: "" }],
      feriados: new Map([["2026-11-01", "Todos los Santos"]]),
    });
    expect(filas.map((f) => f.trabajador.rut)).toEqual(["1-9"]);
    const f = filas[0];
    expect(f.dias).toHaveLength(30);
    expect(f.dias[0].estado).toBe("Libre"); // 01/11: domingo y feriado, antes del ingreso
    // Días hábiles 02–20: 15. Presente 1, Falta salida 1, Justificado 1, Ausente 12.
    expect(f.totales).toEqual({ Presente: 1, "Falta entrada": 0, "Falta salida": 1, Ausente: 12, Justificado: 1 });
    expect(f.minutosTotales).toBe(480);
  });
});
