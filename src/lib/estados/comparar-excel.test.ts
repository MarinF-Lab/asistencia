/**
 * Compara la lógica de estados con la hoja "Control" de la planilla Excel que se usaba antes.
 * Solo corre si los archivos reales están en Descargas (no se versionan: tienen datos personales).
 */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { read, utils } from "xlsx";
import { interpretarFilas } from "@/lib/importacion/interpretar";
import { leerLibro } from "@/lib/importacion/leer";
import { cambiosTrabajadores } from "@/lib/importacion/plan";
import { normalizarRut } from "@/lib/modelo/rut";
import { calcularPeriodo, ESTADOS_TOTALES } from "./estados";

const XLS = join(homedir(), "Downloads", "Asistencia_20-11-2026.xls");
const EXCEL = join(homedir(), "Downloads", "Asistencia_20-11-2026.xlsx");

describe.skipIf(!existsSync(XLS) || !existsSync(EXCEL))("coincide con la planilla Excel actual", () => {
  it("mismos estados por trabajador y día, y mismos totales (01/11 al 20/11/2026)", () => {
    const { filas } = interpretarFilas(leerLibro(readFileSync(XLS), XLS));
    const trabajadores = cambiosTrabajadores(filas, new Map()).map((c) => ({
      rut: c.rut,
      nombre: c.datos.nombre,
      area: c.datos.area,
      supervisor: c.datos.supervisor,
      fechaIngreso: c.datos.fechaIngreso,
      fechaBaja: null,
      activo: true,
      ultimaMarcacion: c.datos.ultimaMarcacion,
    }));
    const calculado = calcularPeriodo({
      desde: "2026-11-01",
      hasta: "2026-11-20",
      hoy: "2026-11-20",
      trabajadores,
      marcaciones: filas,
      justificaciones: [],
      feriados: new Map([["2026-11-01", "Día de Todos los Santos"]]),
    });

    const hoja = read(readFileSync(EXCEL)).Sheets["Control"];
    const excel = utils
      .sheet_to_json<string[]>(hoja, { header: 1, raw: false, defval: "" })
      .slice(6)
      .filter((r) => r[0]);

    expect(calculado).toHaveLength(excel.length);
    const diferencias: string[] = [];
    for (const r of excel) {
      const rut = normalizarRut(r[0]);
      const fila = calculado.find((f) => f.trabajador.rut === rut);
      if (!fila) {
        diferencias.push(`${r[1]}: no aparece`);
        continue;
      }
      fila.dias.forEach((d, i) => {
        const esperado = r[4 + i] || null;
        // La planilla marcaba "Ausente" incluso antes de la primera marcación; la app no (regla nueva).
        if (esperado === "Ausente" && d.estado === null && d.fecha < fila.trabajador.fechaIngreso) return;
        if ((d.estado ?? null) !== esperado) diferencias.push(`${r[1]} ${d.fecha}: Excel=${esperado} App=${d.estado}`);
      });
      ESTADOS_TOTALES.forEach((e, i) => {
        const esperado = Number(r[24 + i]);
        const ajustado =
          e === "Ausente"
            ? esperado - fila.dias.filter((d, j) => d.estado === null && r[4 + j] === "Ausente").length
            : esperado;
        if (fila.totales[e] !== ajustado) diferencias.push(`${r[1]} total ${e}: Excel=${esperado} App=${fila.totales[e]}`);
      });
    }
    expect(diferencias).toEqual([]);
  });
});
