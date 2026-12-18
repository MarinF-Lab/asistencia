import { describe, expect, it } from "vitest";
import { read, utils } from "xlsx";
import { calcularPeriodo, type TrabajadorEstado } from "@/lib/estados/estados";
import { rangoFechas } from "@/lib/modelo/fechas";
import { libroExcel } from "./excel";
import { disponerMatriz } from "./pdf";
import { semanasDelMes, tablaControl, textoCelda } from "./tablas";

const t: TrabajadorEstado = {
  rut: "17717808-K", nombre: "ALEXIS VALLEJOS", area: "FUNDO", supervisor: "SUP A",
  fechaIngreso: "2026-11-01", fechaBaja: null, activo: true, ultimaMarcacion: "2026-11-20",
};
const filas = calcularPeriodo({
  desde: "2026-11-02",
  hasta: "2026-11-04",
  hoy: "2026-11-20",
  trabajadores: [t],
  marcaciones: [{ rut: t.rut, fecha: "2026-11-02", horaEntrada: "07:58:00", fechaSalida: "2026-11-02", horaSalida: "17:30:00" }],
  justificaciones: [{ rut: t.rut, desde: "2026-11-04", hasta: "2026-11-04", tipo: "Vacaciones", observacion: "" }],
  feriados: new Map(),
});

describe("tablaControl", () => {
  it("una fila por trabajador con estados por día, totales y horas", () => {
    const tb = tablaControl({ filas, fechas: rangoFechas("2026-11-02", "2026-11-04"), mesTexto: "noviembre 2026", busqueda: "", generado: "x" });
    expect(tb.encabezado.slice(0, 7)).toEqual(["RUT", "Nombre", "Área", "Supervisor", "02", "03", "04"]);
    expect(tb.encabezado2?.slice(4, 7)).toEqual(["Lun", "Mar", "Mié"]);
    expect(tb.filas[0].slice(0, 7)).toEqual(["17.717.808-K", "ALEXIS VALLEJOS", "FUNDO", "SUP A", "Presente", "Ausente", "Justificado"]);
    // Presentes, Medias, Ausentes (los justificados no se cuentan) y horas.
    expect(tb.encabezado.slice(7)).toEqual(["Presentes", "Medias", "Ausentes", "Horas"]);
    expect(tb.filas[0].slice(7, 10)).toEqual([1, 0, 1]);
    expect(textoCelda(tb.filas[0][10])).toBe("9:32");
    expect(tb.nombreArchivo).toBe("control_2026-11");
  });
});

describe("tablaControl con opciones", () => {
  it("recorta el período, recalcula totales y oculta columnas", () => {
    const tb = tablaControl({
      filas,
      fechas: rangoFechas("2026-11-02", "2026-11-04"),
      mesTexto: "noviembre 2026",
      busqueda: "",
      generado: "x",
      desde: "2026-11-03",
      hasta: "2026-11-04",
      mostrarRut: false,
      mostrarAreaSupervisor: false,
    });
    expect(tb.encabezado.slice(0, 3)).toEqual(["Nombre", "03", "04"]);
    expect(tb.columnasFijas).toBe(1);
    expect(tb.filas[0].slice(0, 3)).toEqual(["ALEXIS VALLEJOS", "Ausente", "Justificado"]);
    // Totales solo del 03 y 04: Presentes 0, Medias 0, Ausentes 1; horas 0.
    expect(tb.filas[0].slice(3, 6)).toEqual([0, 0, 1]);
    expect(textoCelda(tb.filas[0][6])).toBe("0:00");
    expect(tb.estados?.[0]).toHaveLength(tb.encabezado.length);
    expect(tb.nombreArchivo).toBe("control_2026-11-03_2026-11-04");
  });

  it("semanas del mes de lunes a domingo", () => {
    expect(semanasDelMes(rangoFechas("2026-11-01", "2026-11-30"))).toEqual([
      { desde: "2026-11-01", hasta: "2026-11-01" },
      { desde: "2026-11-02", hasta: "2026-11-08" },
      { desde: "2026-11-09", hasta: "2026-11-15" },
      { desde: "2026-11-16", hasta: "2026-11-22" },
      { desde: "2026-11-23", hasta: "2026-11-29" },
      { desde: "2026-11-30", hasta: "2026-11-30" },
    ]);
  });
});

describe("disponerMatriz (tamaño del PDF)", () => {
  const enc = (fijas: string[], dias: number) => [
    ...fijas,
    ...Array.from({ length: dias }, (_, i) => String(i + 1)),
    "Presentes", "Medias", "Ausentes", "Horas",
  ];
  it("una semana con todas las columnas usa letra grande", () => {
    const d = disponerMatriz(enc(["RUT", "Nombre", "Área", "Supervisor"], 7), 4);
    expect(d.letra).toBeGreaterThanOrEqual(9);
  });
  it("el mes completo sin área ni supervisor cabe con letra mayor que antes (5,5 pt)", () => {
    const d = disponerMatriz(enc(["RUT", "Nombre"], 30), 2);
    expect(d.letra).toBeGreaterThanOrEqual(7.5);
    expect(d.anchos.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(356 - 14);
  });
  it("menos columnas o menos días nunca dan letra más chica", () => {
    const mesTodo = disponerMatriz(enc(["RUT", "Nombre", "Área", "Supervisor"], 30), 4).letra;
    const mesSinCols = disponerMatriz(enc(["Nombre"], 30), 1).letra;
    expect(mesSinCols).toBeGreaterThanOrEqual(mesTodo);
  });
});

describe("libroExcel", () => {
  it("genera un .xlsx legible con título, filtros, encabezado y horas como tiempo", () => {
    const tb = tablaControl({ filas, fechas: rangoFechas("2026-11-02", "2026-11-04"), mesTexto: "noviembre 2026", busqueda: "", generado: "x" });
    const datos = libroExcel(tb);
    const hoja = read(datos).Sheets["Control"];
    const aoa = utils.sheet_to_json<string[]>(hoja, { header: 1, raw: false, defval: "" });
    expect(aoa[0][0]).toBe("Control de asistencia — noviembre 2026");
    const iEnc = aoa.findIndex((r) => r[0] === "RUT");
    expect(aoa[iEnc + 2].slice(0, 5)).toEqual(["17.717.808-K", "ALEXIS VALLEJOS", "FUNDO", "SUP A", "Presente"]);
    expect(aoa[iEnc + 2][10]).toBe("9:32");
  });
});

describe("día de ingreso en la exportación", () => {
  const conIngreso = calcularPeriodo({
    desde: "2026-11-02",
    hasta: "2026-11-04",
    hoy: "2026-11-20",
    trabajadores: [{ ...t, fechaIngreso: "2026-11-03" }],
    marcaciones: [{ rut: t.rut, fecha: "2026-11-03", horaEntrada: "08:00:00", fechaSalida: "2026-11-03", horaSalida: "17:00:00" }],
    justificaciones: [],
    feriados: new Map(),
  });
  const base = { filas: conIngreso, fechas: rangoFechas("2026-11-02", "2026-11-04"), mesTexto: "noviembre 2026", busqueda: "", generado: "x" };

  it("marca solo la celda del día de ingreso cuando se pide", () => {
    const tb = tablaControl({ ...base, marcarIngreso: true });
    const dias = tb.ingreso![0].slice(4, 7);
    expect(dias).toEqual([false, true, false]);
    expect(tb.ingreso![0]).toHaveLength(tb.encabezado.length);
    expect(tablaControl(base).ingreso).toBeUndefined();
  });

  it("en Excel la celda dice Ingreso y el PDF se genera", async () => {
    const tb = tablaControl({ ...base, marcarIngreso: true });
    const aoa = utils.sheet_to_json<string[]>(read(libroExcel(tb)).Sheets["Control"], { header: 1, raw: false, defval: "" });
    const fila = aoa.find((r) => r[1] === "ALEXIS VALLEJOS")!;
    expect(fila[5]).toBe("Presente · Ingreso");
    const { generarPdf } = await import("./pdf");
    const pdf = await generarPdf(tb, "matriz");
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
  });
});
