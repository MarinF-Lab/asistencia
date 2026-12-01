import { describe, expect, it } from "vitest";
import { read, utils } from "xlsx";
import { filtrarRegistros, resumirPorTrabajador, totalizar, type RegistroReporte } from "@/lib/horas-extras/reportes";
import { libroExcel } from "./excel";
import { disponerDias, generarPdf } from "./pdf";
import { textoCelda, type TablaExportable } from "./tablas";
import { tablaHEPorDia, tablaHEPorTrabajador, type DatosReporteHE } from "./tablas-he";

const reg = (rut: string, nombre: string, fecha: string, horas50: number, horas100 = 0, faena = "COSECHA"): RegistroReporte => ({
  rut, nombre, fecha, horas50, horas100, faena, area: "FUNDO", cultivo: "CEREZOS", cargo: "JORNAL",
});
const registros = [
  reg("2", "BERTA ROJAS", "2026-11-03", 0.5),
  reg("1", "ANA SOTO", "2026-11-22", 0, 7),
  reg("1", "ANA SOTO", "2026-11-02", 1.5),
  reg("1", "ANA SOTO", "2026-11-02", 1, 2, "SECADO"),
  reg("3", "CARLOS DÍAZ", "2026-11-03", 2),
];
const tarifa = (rut: string, ficha: string, valor50: number, valor100: number) => ({ rut, nombre: "", ficha, valor50, valor100 });
const tarifas = new Map([
  ["1", tarifa("1", "1142", 3837.72, 5116.96)],
  ["2", tarifa("2", "", 4390.26, 5853.68)],
]);
const datos = (extra: Partial<DatosReporteHE> = {}): DatosReporteHE => ({
  registros, tarifas, desde: "2026-11-01", hasta: "2026-11-30", busqueda: "", generado: "hoy", ...extra,
});
const texto = (t: TablaExportable) => t.filas.map((f) => f.map(textoCelda));

describe("reporte por trabajador", () => {
  it("suma horas y montos por persona, ordena por nombre y agrega el total", () => {
    const t = tablaHEPorTrabajador(datos());
    expect(t.encabezado).toEqual(["Ficha", "Trabajador", "Valor 50%", "Valor 100%", "Horas 50%", "Horas 100%", "Total horas", "Total $"]);
    // Ana: 1,5×3837,72 → 5757; 1×3837,72 + 2×5116,96 → 14072; 7×5116,96 → 35819. Cada registro se redondea, como en Registro.
    expect(texto(t)).toEqual([
      ["1142", "ANA SOTO", "$ 3.838", "$ 5.117", "2,5", "9", "11,5", "$ 55.648"],
      ["", "BERTA ROJAS", "$ 4.390", "$ 5.854", "0,5", "0", "0,5", "$ 2.195"],
      ["", "CARLOS DÍAZ", "", "", "2", "0", "2", "Sin tarifa"],
      ["", "Total general", "", "", "5", "9", "14", "$ 57.843"],
    ]);
    expect(t.subtotales).toEqual([3]);
    expect(t.subtitulo).toContain("1 trabajador sin tarifa: no se incluyen en el total en pesos");
    expect(t.subtitulo.at(-1)).toBe("Generado: hoy");
  });

  it("supervisores: sin ficha, valores ni montos en ninguna parte", () => {
    for (const t of [tablaHEPorTrabajador(datos({ tarifas: null })), tablaHEPorDia(datos({ tarifas: null }))]) {
      expect(t.encabezado[0]).toBe("Trabajador");
      expect(JSON.stringify(t)).not.toMatch(/\$|pesos|Ficha|Valor|1142|tarifa/);
      for (const f of t.filas) expect(f).toHaveLength(t.encabezado.length);
    }
    expect(texto(tablaHEPorTrabajador(datos({ tarifas: null })))[0]).toEqual(["ANA SOTO", "2,5", "9", "11,5"]);
    expect(resumirPorTrabajador(registros, null).every((r) => r.monto === null && r.tarifa === null)).toBe(true);
  });

  it("la búsqueda limita el reporte y queda indicada", () => {
    const filtrados = filtrarRegistros(registros, " secado ");
    expect(totalizar(resumirPorTrabajador(filtrados, tarifas))).toEqual({ horas50: 1, horas100: 2, monto: 14072 });
    expect(tablaHEPorTrabajador(datos({ registros: filtrados, busqueda: " secado " })).subtitulo[1]).toBe('Búsqueda: "secado"');
  });
});

describe("reporte por día", () => {
  it("muestra solo los días con horas y separa los totales al 50% y al 100%", () => {
    const t = tablaHEPorDia(datos());
    expect(t.encabezado).toEqual(["Ficha", "Trabajador", "02/11", "03/11", "22/11", "50%", "100%", "Total"]);
    expect(t.encabezado2).toEqual(["", "", "Lun", "Mar", "Dom", "", "", ""]);
    expect(texto(t)).toEqual([
      ["1142", "ANA SOTO", "4,5", "", "7", "2,5", "9", "11,5"],
      ["", "BERTA ROJAS", "", "0,5", "", "0,5", "0", "0,5"],
      ["", "CARLOS DÍAZ", "", "2", "", "2", "0", "2"],
      ["", "Total al 50%", "2,5", "2,5", "", "5", "", "5"],
      ["", "Total al 100%", "2", "", "7", "", "9", "9"],
      ["", "Total general", "4,5", "2,5", "7", "5", "9", "14"],
    ]);
    expect(t.subtotales).toEqual([3, 4, 5]);
    expect(JSON.stringify(t)).not.toMatch(/pesos/);
  });
});

describe("archivos", () => {
  it("Excel: hoja con su nombre, ficha y horas como números, y montos con formato de pesos", () => {
    const t = tablaHEPorTrabajador(datos());
    const libro = read(libroExcel(t), { type: "array", cellNF: true });
    expect(libro.SheetNames).toEqual(["Por trabajador"]);
    const hoja = libro.Sheets["Por trabajador"];
    const filas = utils.sheet_to_json<unknown[]>(hoja, { header: 1 });
    const enc = filas.findIndex((f) => f[0] === "Ficha");
    expect(filas[enc + 1]).toEqual([1142, "ANA SOTO", 3837.72, 5116.96, 2.5, 9, 11.5, 55648]);
    expect(hoja[`H${enc + 2}`]).toMatchObject({ t: "n", v: 55648, z: '"$" #,##0' });
    expect(read(libroExcel(tablaHEPorDia(datos())), { type: "array" }).SheetNames).toEqual(["Por día"]);
  });

  it("PDF por día: baja la letra o cambia de hoja para que quepan los días, y si no, los divide", () => {
    const enc = (n: number) => ["Ficha", "Trabajador", ...Array<string>(n).fill("01/11"), "50%", "100%", "Total"];
    expect(disponerDias(enc(10), 2)).toMatchObject({ formato: "a4", letra: 9, cabe: true });
    const mes = disponerDias(enc(31), 2);
    expect(mes.cabe).toBe(true);
    expect(mes.anchos.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(355.6 - 14);
    // Si sobra espacio, se lo queda la columna del nombre (hasta 82 mm con letra de 9).
    expect(disponerDias(enc(5), 2).anchos.slice(0, 2)).toEqual([13, 82]);
    expect(disponerDias(enc(5).slice(1), 1).anchos[0]).toBe(82);
    expect(disponerDias(enc(60), 2).cabe).toBe(false);
  });

  it("PDF: genera archivos válidos, también con muchos días y sin tarifas", async () => {
    const muchos = Array.from({ length: 75 }, (_, i) =>
      reg("1", "ANA SOTO", new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10), 10.5),
    );
    const pdfs = await Promise.all([
      generarPdf(tablaHEPorTrabajador(datos()), "lista"),
      generarPdf(tablaHEPorDia(datos()), "dias"),
      generarPdf(tablaHEPorDia(datos({ registros: muchos, tarifas: null })), "dias"),
    ]);
    const paginas = pdfs.map((p) => (new TextDecoder("latin1").decode(p).match(/\/Type \/Page\b(?!s)/g) ?? []).length);
    for (const p of pdfs) expect(new TextDecoder().decode(p.slice(0, 5))).toBe("%PDF-");
    expect(paginas.slice(0, 2)).toEqual([1, 1]);
    expect(paginas[2]).toBeGreaterThan(1);
  });
});
