import { describe, expect, it } from "vitest";
import {
  duracionTurno,
  leerHorario,
  leerTurno,
  proponerHorario,
  sugerirHE,
  textoHorario,
  validarHorario,
  type HorarioSemanal,
  type MarcaTurno,
} from "./horario";
import { CONFIG_HE_DEFECTO } from "./modelo";

const T = (entrada: string, salida: string) => ({ entrada, salida });
// Dom libre, Lun-Mar 08:00–17:30, Mié-Vie 08:00–16:30, Sáb libre
const SEMANA: HorarioSemanal = [null, T("08:00", "17:30"), T("08:00", "17:30"), T("08:00", "16:30"), T("08:00", "16:30"), T("08:00", "16:30"), null];

describe("horario semanal", () => {
  it("calcula la duración, también de noche", () => {
    expect(duracionTurno(T("08:00", "17:30"))).toBe(570);
    expect(duracionTurno(T("22:00", "06:00"))).toBe(480);
  });

  it("valida el horario", () => {
    expect(validarHorario(SEMANA)).toBeNull();
    expect(validarHorario(Array(7).fill(null))).toMatch(/al menos un día/);
    expect(validarHorario([null, T("08:00", ""), null, null, null, null, null])).toMatch(/Lun: completa/);
    expect(validarHorario([null, T("08:00", "08:00"), null, null, null, null, null])).toMatch(/iguales/);
    expect(validarHorario([null, T("08:00", "07:00"), null, null, null, null, null])).toMatch(/16 horas/);
  });

  it("lee lo guardado y descarta lo inválido", () => {
    expect(leerHorario(SEMANA)).toEqual(SEMANA);
    expect(leerHorario(undefined)).toBeNull();
    expect(leerHorario([T("08:00", "17:00")])).toBeNull();
  });

  it("resume los días iguales", () => {
    expect(textoHorario(SEMANA)).toBe("Lun–Mar 08:00–17:30 · Mié–Vie 08:00–16:30 · Sáb–Dom libre");
  });

  it("lee el turno de la asistencia", () => {
    expect(leerTurno("08:00-16:30")).toEqual(T("08:00", "16:30"));
    expect(leerTurno("7:00 - 15:00")).toEqual(T("07:00", "15:00"));
    expect(leerTurno("-")).toBeNull();
    expect(leerTurno(null)).toBeNull();
  });
});

describe("proponerHorario", () => {
  it("usa el turno más repetido de cada día y avisa los días que faltan", () => {
    const p = proponerHorario([
      { fecha: "2026-11-02", turno: "08:00-17:30" }, // lunes
      { fecha: "2026-11-09", turno: "08:00-17:30" },
      { fecha: "2026-11-16", turno: "07:00-15:00" },
      { fecha: "2026-11-04", turno: "08:00-16:30" }, // miércoles
      { fecha: "2026-11-07", turno: null }, // sábado sin turno
    ])!;
    expect(p.horario[1]).toEqual(T("08:00", "17:30"));
    expect(p.horario[3]).toEqual(T("08:00", "16:30"));
    expect(p.horario[6]).toBeNull();
    expect(p.faltan).toEqual([2, 4, 5]);
  });

  it("en un empate usa el más reciente", () => {
    const p = proponerHorario([
      { fecha: "2026-11-09", turno: "14:00-22:00" },
      { fecha: "2026-11-02", turno: "07:00-15:00" },
    ])!;
    expect(p.horario[1]).toEqual(T("14:00", "22:00"));
  });

  it("sin turnos no propone nada", () => {
    expect(proponerHorario([{ fecha: "2026-11-07", turno: null }])).toBeNull();
  });
});

describe("sugerirHE", () => {
  const trabajador = { rut: "1-9", nombre: "ANA", supervisor: "S", area: "FUNDO", activo: true, horario: SEMANA as HorarioSemanal | null };
  const m = (fecha: string, e: string | null, s: string | null, fechaSalida: string | null = fecha): MarcaTurno => ({
    rut: "1-9", fecha, horaEntrada: e, horaSalida: s, fechaSalida: s ? fechaSalida : null, turno: null,
  });
  const sugerir = (
    marcas: MarcaTurno[],
    extra: Partial<{ anotadas: { rut: string; fecha: string }[]; feriados: Map<string, string>; horario: HorarioSemanal | null }> = {},
  ) =>
    sugerirHE({
      trabajadores: [{ ...trabajador, horario: extra.horario === undefined ? SEMANA : extra.horario }],
      marcas,
      anotadas: extra.anotadas ?? [],
      feriados: extra.feriados ?? new Map(),
      config: CONFIG_HE_DEFECTO,
    });

  it("sugiere el tiempo sobre la duración del turno, en medias horas hacia abajo", () => {
    const [s] = sugerir([m("2026-11-02", "08:00:00", "19:50:00")]); // lunes: 11:50 − 9:30 = 2:20
    expect(s).toMatchObject({ horas: 2, recargo: 50, motivo: "turno", entrada: "08:00", salida: "19:50" });
    expect(sugerir([m("2026-11-02", "08:00:00", "17:59:00")])).toEqual([]); // 29 minutos
    expect(sugerir([m("2026-11-02", "07:00:00", "16:30:00")])).toEqual([]); // llega y sale antes
  });

  it("usa el turno del día correspondiente", () => {
    expect(sugerir([m("2026-11-03", "08:00:00", "17:30:00")])).toEqual([]); // martes
    expect(sugerir([m("2026-11-04", "08:00:00", "17:30:00")])[0].horas).toBe(1); // miércoles
  });

  it("LO ANOTADO MANDA: no sugiere nada en un día con horas anotadas", () => {
    const marcas = [m("2026-11-02", "08:00:00", "20:00:00"), m("2026-11-03", "08:00:00", "20:00:00")];
    expect(sugerir(marcas, { anotadas: [{ rut: "1-9", fecha: "2026-11-02" }] }).map((s) => s.fecha)).toEqual(["2026-11-03"]);
    // Lo anotado a otra persona no afecta.
    expect(sugerir(marcas, { anotadas: [{ rut: "2-7", fecha: "2026-11-02" }] })).toHaveLength(2);
  });

  it("en días libres y feriados cuenta todo lo marcado", () => {
    expect(sugerir([m("2026-11-07", "08:00:00", "13:10:00")])[0]).toMatchObject({ horas: 5, recargo: 50, motivo: "libre", turno: null });
    expect(sugerir([m("2026-11-08", "08:00:00", "12:00:00")])[0]).toMatchObject({ horas: 4, recargo: 100, motivo: "libre" });
    expect(sugerir([m("2026-11-02", "08:00:00", "12:00:00")], { feriados: new Map([["2026-11-02", "Feriado"]]) })[0]).toMatchObject({
      horas: 4, recargo: 100, motivo: "feriado", turno: null,
    });
  });

  it("no sugiere sin horario, con marca incompleta ni con jornadas dudosas", () => {
    expect(sugerir([m("2026-11-02", "08:00:00", "20:00:00")], { horario: null })).toEqual([]);
    expect(sugerir([m("2026-11-02", "08:00:00", null)])).toEqual([]);
    expect(sugerir([m("2026-11-02", "08:00:00", "12:00:00"), m("2026-11-02", "13:00:00", null)])).toEqual([]);
    expect(sugerir([m("2026-11-02", "08:00:00", "07:00:00", "2026-11-03")])).toEqual([]); // 23 h
  });

  it("suma dos jornadas del mismo día sin contar dos veces lo que se cruza", () => {
    expect(sugerir([m("2026-11-07", "14:00:00", "16:00:00"), m("2026-11-07", "08:00:00", "12:00:00")])[0]).toMatchObject({
      horas: 6, entrada: "08:00", salida: "16:00",
    });
    expect(sugerir([m("2026-11-07", "08:00:00", "12:00:00"), m("2026-11-07", "10:00:00", "13:00:00")])[0].horas).toBe(5);
  });

  it("acepta turnos que terminan al día siguiente", () => {
    const noche: HorarioSemanal = [null, T("22:00", "06:00"), null, null, null, null, null];
    expect(sugerir([m("2026-11-02", "22:00:00", "08:00:00", "2026-11-03")], { horario: noche })[0]).toMatchObject({ horas: 2, salida: "08:00" });
  });
});
