import { describe, expect, it } from "vitest";
import { read, utils } from "xlsx";
import { armarConsulta } from "@/lib/consulta/filtros";
import { calcularPeriodo, type TrabajadorEstado } from "@/lib/estados/estados";
import { rangoFechas } from "@/lib/modelo/fechas";
import { libroExcel } from "./excel";
import { tablaConsulta, tablaControl, textoCelda } from "./tablas";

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
const filtros = { supervisores: [], areas: [], estados: [], ruts: [], desde: "2026-11-02", hasta: "2026-11-04" };

describe("tablaControl", () => {
  it("una fila por trabajador con estados por día, totales y horas", () => {
    const tb = tablaControl({ filas, fechas: rangoFechas("2026-11-02", "2026-11-04"), mesTexto: "noviembre 2026", busqueda: "", generado: "x" });
    expect(tb.encabezado.slice(0, 7)).toEqual(["RUT", "Nombre", "Área", "Supervisor", "02", "03", "04"]);
    expect(tb.encabezado2?.slice(4, 7)).toEqual(["Lun", "Mar", "Mié"]);
    expect(tb.filas[0].slice(0, 7)).toEqual(["17.717.808-K", "ALEXIS VALLEJOS", "FUNDO", "SUP A", "Presente", "Ausente", "Justificado"]);
    expect(tb.filas[0].slice(7, 12)).toEqual([1, 0, 0, 1, 1]);
    expect(textoCelda(tb.filas[0][12])).toBe("9:32");
    expect(tb.nombreArchivo).toBe("control_2026-11");
  });
});

describe("tablaConsulta", () => {
  it("incluye filas por día, subtotal por trabajador y describe los filtros", () => {
    const tb = tablaConsulta({
      grupos: armarConsulta(filas, { ...filtros, estados: ["Presente", "Justificado"] }),
      filtros: { ...filtros, estados: ["Presente", "Justificado"], ruts: [t.rut] },
      nombres: new Map([[t.rut, t.nombre]]),
      generado: "x",
    });
    expect(tb.filas.map((f) => textoCelda(f[0]) + "|" + textoCelda(f[4]))).toEqual([
      "ALEXIS VALLEJOS|Presente",
      "ALEXIS VALLEJOS|Justificado",
      "Subtotal ALEXIS VALLEJOS|",
    ]);
    expect(tb.subtotales).toEqual([2]);
    expect(tb.subtitulo).toContain("Estado: Presente, Justificado");
    expect(tb.subtitulo).toContain("Trabajador: ALEXIS VALLEJOS");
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
    expect(aoa[iEnc + 2][12]).toBe("9:32");
  });
});
