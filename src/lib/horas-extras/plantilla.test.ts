import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { utils, write } from "xlsx";
import { leerTarifasPlantilla, montoHE, planTarifas } from "./modelo";
import { leerHoja, leerHojas } from "./leer-hoja";
import { interpretarBase, leerHoraFlexible, nombreCalza, planPlantilla, type HEGuardada } from "./plantilla";

const ENC = ["FECHA", "FICHA", "NOMBRE", "FAENA", "CULTIVO", "VALOR 50%", "VALOR 100%", "HOR 50%", "HOR 100%", "TOTAL HOR", "TOTAL 50%", "TOTAL 100%", "SUMA TOTAL", "ENTRADA", "SALIDA", "CARGO"];
const fila = (fecha: unknown, ficha: unknown, nombre: string, h50: unknown, h100: unknown, extra: Partial<{ faena: string; cultivo: string; ent: unknown; sal: unknown; cargo: string }> = {}) =>
  [fecha, ficha, nombre, extra.faena ?? "VARIOS", extra.cultivo ?? "AGRICOLA", "", "", h50, h100, "", "", "", "", extra.ent ?? "", extra.sal ?? "", extra.cargo ?? "JORNAL"];

const trabajadores = [
  { rut: "18426111-1", nombre: "ANDRES FRANCISCO MUÑOZ LILLO", supervisor: "LUIS", area: "FUNDO" },
  { rut: "18286834-5", nombre: "BERNAVE ANDRÉS SEPÚLVEDA LASTRA", supervisor: "CONSTANZA", area: "FUNDO" },
  { rut: "11111111-1", nombre: "JUAN PEREZ SOTO", supervisor: "X", area: "FUNDO" },
  { rut: "22222222-2", nombre: "JUAN PEREZ ROJAS", supervisor: "X", area: "FUNDO" },
];
const tarifas = [{ rut: "18426111-1", nombre: "ANDRES FRANCISCO MUÑOZ LILLO", ficha: "49", valor50: 5751.96, valor100: 7669.28 }];

describe("utilidades", () => {
  it("nombre corto calza con el completo (sin tildes, en orden)", () => {
    expect(nombreCalza("BERNAVE SEPULVEDA", "BERNAVE ANDRÉS SEPÚLVEDA LASTRA")).toBe(true);
    expect(nombreCalza("SEPULVEDA BERNAVE", "BERNAVE ANDRÉS SEPÚLVEDA LASTRA")).toBe(false);
    expect(nombreCalza("ANDRES MUÑOZ", "ANDRES FRANCISCO MUÑOZ LILLO")).toBe(true);
  });
  it("lee horas con barra, punto o fracción de Excel", () => {
    expect(leerHoraFlexible("14/00")).toBe("14:00:00");
    expect(leerHoraFlexible("07.30")).toBe("07:30:00");
    expect(leerHoraFlexible(0.2916666666666667)).toBe("07:00:00");
    expect(leerHoraFlexible("")).toBeNull();
  });
});

describe("interpretarBase", () => {
  it("asocia por ficha y por nombre, lee horas y reporta errores", () => {
    const r = interpretarBase(
      [
        ENC,
        fila(46328, 49, "ANDRES MUÑOZ", 5, "", { ent: "14/00", sal: "19/00" }), // 02/11 por ficha
        fila(46348, "", "BERNAVE SEPULVEDA", "", 7, { cultivo: "CEREZOS" }), // 22/11 por nombre
        fila(46348, 999, "NADIE", 1, ""), // ficha desconocida
        fila(46348, "", "JUAN PEREZ", 1, ""), // ambiguo
        fila(46348, 49, "ANDRES MUÑOZ", "", ""), // sin horas
        fila("", 49, "ANDRES MUÑOZ", 1, ""), // sin fecha
      ],
      { trabajadores, tarifas },
    );
    expect(r.filas.map((f) => [f.rut, f.fecha, f.horas50, f.horas100, f.entrada, f.salida])).toEqual([
      ["18426111-1", "2026-11-02", 5, 0, "14:00:00", "19:00:00"],
      ["18286834-5", "2026-11-22", 0, 7, null, null],
    ]);
    expect(r.errores.map((e) => e.fila)).toEqual([4, 5, 6, 7]);
    expect(r.errores[1].motivo).toMatch(/coincide con 2/);
    expect([r.desde, r.hasta]).toEqual(["2026-11-02", "2026-11-22"]);
  });

  // Dos "JUAN PEREZ" con distinta tarifa: el valor hora de la fila decide quién es.
  const tarifas2 = [
    ...tarifas,
    { rut: "11111111-1", nombre: "JUAN PEREZ SOTO", ficha: "59", valor50: 5751.96, valor100: 7669.28 },
    { rut: "22222222-2", nombre: "JUAN PEREZ ROJAS", ficha: "", valor50: 3837.72, valor100: 5116.96 },
  ];
  const conValor = (fecha: number, ficha: unknown, nombre: string, h50: number, v50: number) => {
    const f = fila(fecha, ficha, nombre, h50, "");
    f[5] = v50;
    return f;
  };

  it("con nombres repetidos, el valor hora de la fila elige a la persona correcta", () => {
    const r = interpretarBase(
      [ENC, conValor(46328, 59, "JUAN PEREZ", 1, 5751.96), conValor(46329, "", "JUAN PEREZ", 2, 3837.72)],
      { trabajadores, tarifas: tarifas2 },
    );
    expect(r.errores).toEqual([]);
    expect(r.filas.map((f) => [f.rut, f.horas50])).toEqual([
      ["11111111-1", 1], // ficha 59 → Soto
      ["22222222-2", 2], // sin ficha, valor 3.838 → Rojas
    ]);
  });

  it("entre dos con el mismo nombre, si uno tiene otra tarifa, es el que no tiene tarifa", () => {
    const sinRojas = tarifas2.filter((t) => t.rut !== "22222222-2"); // Rojas sin tarifa
    const r = interpretarBase([ENC, conValor(46329, "", "JUAN PEREZ", 2, 3837.72)], { trabajadores, tarifas: sinRojas });
    expect(r.filas.map((f) => f.rut)).toEqual(["22222222-2"]);
    expect(r.tarifasPropuestas.map((t) => [t.rut, t.valor50, t.valor100])).toEqual([["22222222-2", 3837.72, 5116.96]]);
  });

  it("si la tarifa no coincide con el valor de la fila, no asigna y avisa", () => {
    const r = interpretarBase([ENC, conValor(46328, 49, "ANDRES MUÑOZ", 1, 4390)], { trabajadores, tarifas });
    expect(r.filas).toEqual([]);
    expect(r.errores[0].motivo).toMatch(/podría ser otra persona/);
  });

  it("también compara el valor 100%, y lo propone tal como viene", () => {
    const f = conValor(46328, 49, "ANDRES MUÑOZ", 1, 5751.96);
    f[6] = 9000;
    expect(interpretarBase([ENC, f], { trabajadores, tarifas }).errores[0].motivo).toMatch(/100%: \$9\.000.*100%: \$7\.669/);
    const nueva = interpretarBase([ENC, f], { trabajadores, tarifas: [] });
    expect(nueva.tarifasPropuestas.map((t) => [t.valor50, t.valor100])).toEqual([[5751.96, 9000]]);
  });

  it("propone la tarifa de la plantilla a quien no tiene", () => {
    const r = interpretarBase([ENC, conValor(46328, "", "BERNAVE SEPULVEDA", 1, 3837.72)], { trabajadores, tarifas });
    expect(r.tarifasPropuestas).toEqual([{ rut: "18286834-5", nombre: "BERNAVE ANDRÉS SEPÚLVEDA LASTRA", ficha: "", valor50: 3837.72, valor100: 5116.96 }]);
  });

  it("suma filas repetidas del mismo trabajador, día, faena y cultivo", () => {
    const r = interpretarBase([ENC, fila(46328, 49, "ANDRES MUÑOZ", 1, ""), fila(46328, 49, "ANDRES MUÑOZ", 1.5, "")], { trabajadores, tarifas });
    expect(r.filas).toHaveLength(1);
    expect(r.filas[0].horas50).toBe(2.5);
  });
});

describe("importar BASE y VALOR HORA juntas", () => {
  it("lee solo las hojas pedidas, sin importar mayúsculas, y null si no existe", () => {
    const libro = utils.book_new();
    for (const [nombre, valor] of [["Resumen", "x"], ["base", 3837.72], ["VALOR  HORA", "y"]] as const)
      utils.book_append_sheet(libro, utils.aoa_to_sheet([[valor]]), nombre);
    const datos = write(libro, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    expect(leerHojas(datos, ["BASE", "VALOR HORA", "OTRA"])).toEqual([[[3837.72]], [["y"]], null]);
    expect(leerHojas(datos, ["OTRA"])).toEqual([null]);
    expect(leerHoja(datos, "Base")).toEqual([[3837.72]]);
  });

  it("reconoce por la ficha nueva a dos personas que el nombre no permite distinguir", () => {
    const guardadas = new Map(
      [["11111111-1", "JUAN PEREZ SOTO", "1"], ["22222222-2", "JUAN PEREZ ROJAS", "2"]].map(([rut, nombre, ficha]) => [
        rut,
        { rut, nombre, ficha, valor50: 3837.72, valor100: 5116.96 },
      ]),
    );
    const celdas = [ENC, fila(46328, 60, "JUAN PEREZ", 1, "")];
    expect(interpretarBase(celdas, { trabajadores, tarifas: [...guardadas.values()] }).errores).toHaveLength(1);
    const { vigentes } = planTarifas([{ ...guardadas.get("22222222-2")!, ficha: "60" }], guardadas);
    const r = interpretarBase(celdas, { trabajadores, tarifas: [...vigentes.values()] });
    expect([r.errores, r.filas.map((f) => f.rut)]).toEqual([[], ["22222222-2"]]);
  });
});

describe("planPlantilla", () => {
  it("reimportar no duplica: nuevas, actualizadas y sin cambios", () => {
    const { filas } = interpretarBase(
      [ENC, fila(46328, 49, "ANDRES MUÑOZ", 2, ""), fila(46329, 49, "ANDRES MUÑOZ", 3, ""), fila(46330, 49, "ANDRES MUÑOZ", 1, "")],
      { trabajadores, tarifas },
    );
    const g = (id: string, fecha: string, h: number) => ({ id, rut: "18426111-1", fecha, faena: "VARIOS", cultivo: "AGRICOLA", horas50: h, horas100: 0, cargo: "JORNAL", entrada: null, salida: null });
    const plan = planPlantilla(filas, [g("a", "2026-11-02", 2), g("b", "2026-11-03", 1)]);
    expect(plan.sinCambios).toBe(1);
    expect(plan.actualizadas.map((x) => x.id)).toEqual(["b"]);
    expect(plan.nuevas.map((f) => f.fecha)).toEqual(["2026-11-04"]);
  });

  describe("registros de plantilla que no vienen en el archivo", () => {
    const g = (id: string, extra: Partial<HEGuardada> = {}): HEGuardada => ({
      id, origen: "plantilla", rut: "18426111-1", nombre: "ANDRES FRANCISCO MUÑOZ LILLO", fecha: "2026-11-02",
      faena: "VARIOS", cultivo: "AGRICOLA", horas50: 2, horas100: 0, cargo: "JORNAL", entrada: null, salida: null, ...extra,
    });
    const resumen = (p: ReturnType<typeof planPlantilla>) => p.sobrantes.map((s) => [s.registro.id, s.posibleDoble, s.conError]);
    const { filas } = interpretarBase([ENC, fila(46328, 49, "ANDRES MUÑOZ", 2, "")], { trabajadores, tarifas });

    it("los informa sin marcar un pago doble, y nunca incluye lo manual", () => {
      const otro = { rut: "18286834-5", nombre: "BERNAVE ANDRÉS SEPÚLVEDA LASTRA" };
      const plan = planPlantilla(filas, [g("ok"), g("otra-planilla", otro), g("mano", { ...otro, origen: "manual" })]);
      expect(resumen(plan)).toEqual([["otra-planilla", null, false]]);
    });

    it("pide decidir si el archivo trae el mismo día con otra faena o cultivo", () => {
      const plan = planPlantilla(filas, [g("faena", { faena: "COSECHA" }), g("cultivo", { cultivo: "CEREZOS" }), g("otro-dia", { fecha: "2026-11-03" })]);
      expect(resumen(plan)).toEqual([["faena", "mismoDia", false], ["cultivo", "mismoDia", false], ["otro-dia", null, false]]);
      expect(plan.nuevas).toHaveLength(1);
    });

    it("pide decidir si las mismas horas pasaron a otra persona de nombre parecido", () => {
      const r = interpretarBase([ENC, fila(46328, 60, "JUAN PEREZ", 2, "")], {
        trabajadores,
        tarifas: [{ rut: "22222222-2", nombre: "JUAN PEREZ ROJAS", ficha: "60", valor50: 3837.72, valor100: 5116.96 }],
      });
      const soto = { rut: "11111111-1", nombre: "JUAN PEREZ SOTO" };
      const plan = planPlantilla(r.filas, [g("antes", soto), g("otras-horas", { ...soto, horas50: 3 }), g("otro-nombre")]);
      expect(resumen(plan)).toEqual([["antes", "otraPersona", false], ["otras-horas", null, false], ["otro-nombre", null, false]]);
    });

    it("avisa si su fila puede ser una de las que dan error", () => {
      const conError = fila(46329, 49, "ANDRES MUÑOZ", 1, "");
      conError[5] = 4390; // el valor hora ya no coincide con la tarifa
      const r = interpretarBase([ENC, fila(46328, 49, "ANDRES MUÑOZ", 2, ""), fila(46331, 49, "ANDRES MUÑOZ", 2, ""), conError], { trabajadores, tarifas });
      expect(r.errores.map((e) => e.fecha)).toEqual(["2026-11-03"]);
      const plan = planPlantilla(r.filas, [g("con-error", { fecha: "2026-11-03" }), g("sin-error", { fecha: "2026-11-04" })], r.errores);
      expect(resumen(plan)).toEqual([["con-error", null, true], ["sin-error", null, false]]);
    });

    it("una fila con la fecha ilegible puede ser cualquier día de esa persona", () => {
      const r = interpretarBase([ENC, fila(46328, 49, "ANDRES MUÑOZ", 2, ""), fila("", 49, "ANDRES MUÑOZ", 1, "")], { trabajadores, tarifas });
      expect(r.errores.map((e) => e.fecha)).toEqual([null]);
      expect(resumen(planPlantilla(r.filas, [g("x", { fecha: "2026-11-03" })], r.errores))).toEqual([["x", null, true]]);
    });
  });

  it("lo anotado reemplaza a la sugerencia del mismo día, aunque coincidan faena y cultivo", () => {
    const { filas } = interpretarBase([ENC, fila(46328, 49, "ANDRES MUÑOZ", 2, "")], { trabajadores, tarifas });
    const g = (id: string, fecha: string, faena: string) => ({ id, origen: "sugerencia", rut: "18426111-1", fecha, faena, cultivo: "AGRICOLA", horas50: 2, horas100: 0, cargo: "JORNAL", entrada: null, salida: null });
    for (const faena of ["VARIOS", ""]) {
      const plan = planPlantilla(filas, [g("mismo-dia", "2026-11-02", faena), g("otro-dia", "2026-11-03", faena)]);
      expect(plan.reemplazadas.map((s) => s.id)).toEqual(["mismo-dia"]);
      expect(plan.nuevas).toHaveLength(1);
      expect(plan.sobrantes).toEqual([]);
    }
  });
});

const PLANTILLA = join(homedir(), "Downloads", "PLANTILLA HORAS EXTRAS NOVIEMBRE 2026.xlsx");
const ASIST = join(homedir(), "Downloads", "Asistencia_27-11-2026.xls");
describe.skipIf(!existsSync(PLANTILLA) || !existsSync(ASIST))("plantilla real", () => {
  it("lee la hoja BASE de noviembre", async () => {
    const { interpretarFilas } = await import("@/lib/importacion/interpretar");
    const { leerLibro } = await import("@/lib/importacion/leer");
    const asis = [
      ...interpretarFilas(leerLibro(readFileSync(ASIST), ASIST)).filas,
      ...interpretarFilas(leerLibro(readFileSync(join(homedir(), "Downloads", "Asistencia_20-11-2026.xls")), "a.xls")).filas,
    ];
    const ts = [...new Map(asis.map((f) => [f.rut, { rut: f.rut, nombre: f.nombre, supervisor: f.supervisor, area: f.area }])).values()];
    const datos = readFileSync(PLANTILLA);
    const tf = leerTarifasPlantilla(leerHoja(datos, "VALOR HORA")!, ts).tarifas;
    const base = leerHoja(datos, "BASE")!;
    const r = interpretarBase(base, { trabajadores: ts, tarifas: tf });
    const horas = r.filas.reduce((s, f) => s + f.horas50 + f.horas100, 0);
    // $ de la app (tarifas + propuestas) vs SUMA TOTAL de la plantilla para las filas importadas.
    const todas = new Map([...tf, ...r.tarifasPropuestas].map((t) => [t.rut, t]));
    const app = r.filas.reduce((s, f) => s + (montoHE(f, todas.get(f.rut)) ?? 0), 0);
    const filasError = new Set(r.errores.map((e) => e.fila));
    const plantilla = base.slice(1).reduce<number>((s, x, i) => s + (filasError.has(i + 2) || typeof x[12] !== "number" ? 0 : (x[12] as number)), 0);
    console.info(
      `BASE: ${r.filas.length} registros, ${horas} h, ${r.errores.length} errores (${r.desde}..${r.hasta}); ` +
        `tarifas propuestas: ${r.tarifasPropuestas.map((t) => t.nombre).join(", ") || "ninguna"}.\n` +
        `$ app ${Math.round(app)} vs $ plantilla ${Math.round(plantilla)} (dif ${Math.round(app - plantilla)})\n` +
        [...new Set(r.errores.map((e) => `${e.nombre || "(sin nombre)"} [ficha ${e.ficha || "-"}]: ${e.motivo}`))].join("\n"),
    );
    expect(r.filas.length).toBeGreaterThan(150);
    expect(Math.abs(app - plantilla)).toBeLessThan(r.filas.length); // diferencias solo de redondeo
  });
});
