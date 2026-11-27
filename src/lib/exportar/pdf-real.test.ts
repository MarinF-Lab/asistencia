/**
 * Genera los PDF de Control y Consulta con el archivo real (si está en Descargas) para revisarlos.
 * Los deja en la carpeta indicada por SALIDA_PDF (no se versionan: tienen datos personales).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { armarConsulta } from "@/lib/consulta/filtros";
import { calcularPeriodo } from "@/lib/estados/estados";
import { interpretarFilas } from "@/lib/importacion/interpretar";
import { leerLibro } from "@/lib/importacion/leer";
import { cambiosTrabajadores } from "@/lib/importacion/plan";
import { rangoFechas } from "@/lib/modelo/fechas";
import { generarPdf } from "./pdf";
import { tablaConsulta, tablaControl } from "./tablas";

const XLS = join(homedir(), "Downloads", "Asistencia_20-11-2026.xls");
const SALIDA = process.env.SALIDA_PDF;

describe.skipIf(!existsSync(XLS))("PDF con datos reales", () => {
  it("genera PDF válidos de Control (matriz) y Consulta (lista)", async () => {
    const { filas } = interpretarFilas(leerLibro(readFileSync(XLS), XLS));
    const trabajadores = cambiosTrabajadores(filas, new Map()).map((c) => ({
      rut: c.rut, nombre: c.datos.nombre, area: c.datos.area, supervisor: c.datos.supervisor,
      fechaIngreso: c.datos.fechaIngreso, fechaBaja: null, activo: true, ultimaMarcacion: c.datos.ultimaMarcacion,
    }));
    const periodo = calcularPeriodo({
      desde: "2026-11-01", hasta: "2026-11-30", hoy: "2026-11-20", trabajadores, marcaciones: filas,
      justificaciones: [], feriados: new Map([["2026-11-01", "Todos los Santos"]]),
    });
    const control = await generarPdf(
      tablaControl({ filas: periodo, fechas: rangoFechas("2026-11-01", "2026-11-30"), mesTexto: "noviembre 2026", busqueda: "", generado: "prueba" }),
      "matriz",
    );
    const filtros = { supervisores: ["CONSTANZA ANDREA MEZA ARAYA"], areas: [], estados: [], ruts: [], desde: "2026-11-01", hasta: "2026-11-20" };
    const consulta = await generarPdf(
      tablaConsulta({ grupos: armarConsulta(periodo, filtros), filtros, nombres: new Map(), generado: "prueba" }),
      "lista",
    );
    for (const pdf of [control, consulta]) {
      expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
      expect(pdf.byteLength).toBeGreaterThan(5000);
    }
    const base = { filas: periodo, fechas: rangoFechas("2026-11-01", "2026-11-30"), mesTexto: "noviembre 2026", busqueda: "", generado: "prueba" };
    const mesSinCols = await generarPdf(tablaControl({ ...base, mostrarAreaSupervisor: false }), "matriz");
    const semana = await generarPdf(tablaControl({ ...base, desde: "2026-11-16", hasta: "2026-11-22" }), "matriz");
    for (const pdf of [mesSinCols, semana]) expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    if (SALIDA) {
      mkdirSync(SALIDA, { recursive: true });
      writeFileSync(join(SALIDA, "control.pdf"), Buffer.from(control));
      writeFileSync(join(SALIDA, "control-sin-area-supervisor.pdf"), Buffer.from(mesSinCols));
      writeFileSync(join(SALIDA, "control-semana.pdf"), Buffer.from(semana));
      writeFileSync(join(SALIDA, "consulta.pdf"), Buffer.from(consulta));
    }
  });
});
