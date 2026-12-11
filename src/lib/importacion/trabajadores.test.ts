import { describe, expect, it } from "vitest";
import { read, utils } from "xlsx";
import { esNominaTrabajadores, interpretarNomina, cambiosNomina } from "./trabajadores";
import { interpretarFilas, FormatoNoReconocido } from "./interpretar";
import { cambiosTrabajadores } from "./plan";

const ENC = [
  "Fecha Ingreso", "Especialidad", "Tipo De Costo", "Supervisor", "RUT", "Nombre", "Primer Apellido",
  "Segundo Apellido", "Email De Contacto", "Estado Civil", "Sexo", "Fecha Nacimiento", "Domicilio", "Comuna",
  "Columna que no se usa",
];
const fila = (o: Partial<Record<string, string>> = {}) => [
  o.ingreso ?? "15/03/2024", "SOLDADOR", "DIRECTO", "Juan Pérez", o.rut ?? "11.111.111-1", "Ana María", "Soto",
  "Rojas", "Ana@Correo.CL", "Soltera", "F", "01/02/1990", "Calle 1 #23", "Talca", "x",
];

describe("interpretarNomina", () => {
  it("reconoce la nómina por su encabezado y no la confunde con la asistencia", () => {
    const celdas = [ENC, fila()];
    expect(esNominaTrabajadores(celdas)).toBe(true);
    expect(() => interpretarFilas(celdas)).toThrow(FormatoNoReconocido);
  });

  it("lee las columnas por nombre, en cualquier orden", () => {
    const orden = [...ENC].reverse();
    const r = interpretarNomina([orden, [...fila()].reverse()]);
    expect(r.errores).toEqual([]);
    expect(r.fichas[0]).toMatchObject({
      rut: "11111111-1",
      nombre: "ANA MARÍA SOTO ROJAS",
      fechaIngreso: "2024-03-15",
      supervisor: "JUAN PÉREZ",
      email: "ana@correo.cl",
      fechaNacimiento: "1990-02-01",
      tipoCosto: "DIRECTO",
      comuna: "Talca",
    });
  });

  it("informa RUT inválido, fecha de ingreso ilegible y RUT repetido", () => {
    const r = interpretarNomina([ENC, fila({ rut: "abc" }), fila({ ingreso: "31/02/2024", rut: "22.222.222-2" }), fila(), fila()]);
    expect(r.fichas).toHaveLength(1);
    expect(r.errores.map((e) => e.motivo)).toEqual([
      'RUT inválido: "abc"',
      'Fecha de ingreso inválida: "31/02/2024"',
      "RUT repetido en el archivo (se usa la primera fila)",
    ]);
  });

  it("lee el formato real de ctrlit: títulos, grupos de columnas y muchas columnas que no se usan", () => {
    const enc = [
      "N°", "Contrato", "Fecha Ingreso", "Fecha Expiración", "Motivo de la Expiración", "Especialidad", "Cargo", "Código",
      "Tipo De Costo", "Supervisor", "Código Centro De Costo", "Descripción Del Centro de Costo", "RUT", "Nombre",
      "Primer Apellido", "Segundo Apellido", "Email De Contacto", "Estado Civil", "Sexo", "Fecha Nacimiento", "Domicilio",
      "Comuna", "Ciudad", "Región", "Teléfono Fijo", "Tel. Celular", "Alergias", "Banco", "N° Cuenta", "Área",
    ];
    const datos = [
      1, "INDEFINIDO", "15/03/2024", null, null, "SOLDADOR", "MAESTRO", "A1", "DIRECTO", "Juan Pérez", "CC1", "OBRA",
      "11.111.111-1", "Ana", "Soto", "Rojas", "a@b.cl", "Soltera", "F", "01/02/1990", "Calle 1", "Talca", "Talca",
      "Maule", "", "", "NO", "BANCO X", "123", "FUNDO",
    ];
    const celdas = [[], [null, "FICHA TIPO"], [null, "INGRESO MASIVO"], [null, "LUGAR DE TRABAJO", null, "INFORMACIÓN BÁSICA PERSONAL"], enc, datos];
    expect(esNominaTrabajadores(celdas)).toBe(true);
    const r = interpretarNomina(celdas);
    expect(r.errores).toEqual([]);
    expect(r.fichas[0]).toMatchObject({
      rut: "11111111-1", nombre: "ANA SOTO ROJAS", fechaIngreso: "2024-03-15", especialidad: "SOLDADOR", tipoCosto: "DIRECTO",
      supervisor: "JUAN PÉREZ", email: "a@b.cl", estadoCivil: "Soltera", sexo: "F", fechaNacimiento: "1990-02-01",
      domicilio: "Calle 1", comuna: "Talca", area: "FUNDO",
    });
    // Las columnas no pedidas (banco, cuenta, salud…) no se guardan.
    const nuevo = cambiosNomina(r.fichas, new Map()).cambios[0].datos;
    expect(nuevo.area).toBe("FUNDO");
    expect(Object.keys(nuevo)).not.toContain("banco");
    // En un trabajador existente, el área cambia si la planilla trae otra.
    const r2 = cambiosNomina(r.fichas, new Map([["11111111-1", { ...nuevo, area: "TRANSVERSAL" }]]));
    expect(r2.cambios[0].diferencias).toEqual([{ campo: "Área", antes: "TRANSVERSAL", despues: "FUNDO" }]);
  });

  it("lee un CSV con punto y coma", () => {
    const csv = [ENC.join(";"), fila().join(";")].join("\n");
    const libro = read(csv, { type: "string", raw: true });
    const celdas = utils.sheet_to_json<unknown[]>(libro.Sheets[libro.SheetNames[0]], { header: 1, raw: true, defval: null });
    expect(interpretarNomina(celdas).fichas[0].rut).toBe("11111111-1");
  });
});

describe("cambiosNomina", () => {
  const ficha = () => interpretarNomina([ENC, fila()]).fichas;

  it("crea trabajadores nuevos con ingreso oficial (sin columna Área, el área queda vacía)", () => {
    const r = cambiosNomina(ficha(), new Map());
    expect(r.cambios[0]).toMatchObject({ nuevo: true });
    expect(r.cambios[0].datos).toMatchObject({ area: "", activo: true, fechaIngreso: "2024-03-15", fechaIngresoOficial: true, ultimaMarcacion: "2024-03-15" });
  });

  it("no crea un trabajador nuevo sin fecha de ingreso", () => {
    const r = cambiosNomina(interpretarNomina([ENC, fila({ ingreso: "" })]).fichas, new Map());
    expect(r.cambios).toEqual([]);
    expect(r.sinFechaIngreso).toHaveLength(1);
  });

  it("solo actualiza lo que cambió y no borra con valores vacíos", () => {
    const guardado = {
      ...cambiosNomina(ficha(), new Map()).cambios[0].datos,
      supervisor: "OTRO",
      area: "MANTENCIÓN",
    };
    const fichas = interpretarNomina([ENC, fila()]).fichas;
    fichas[0].comuna = "";
    const r = cambiosNomina(fichas, new Map([["11111111-1", { ...guardado, comuna: "Talca" }]]));
    expect(r.cambios[0].datos).toEqual({ supervisor: "JUAN PÉREZ" });
    expect(r.cambios[0].diferencias).toEqual([{ campo: "Supervisor", antes: "OTRO", despues: "JUAN PÉREZ" }]);
  });

  it("sin cambios cuando todo coincide", () => {
    const guardado = cambiosNomina(ficha(), new Map()).cambios[0].datos;
    const r = cambiosNomina(ficha(), new Map([["11111111-1", guardado]]));
    expect(r).toMatchObject({ cambios: [], sinCambios: 1 });
  });
});

describe("fecha de ingreso oficial en la importación de asistencias", () => {
  const filaAsistencia = { rut: "11111111-1", fecha: "2024-01-10", fila: 3 } as Parameters<typeof cambiosTrabajadores>[0][number];
  const guardado = { rut: "11111111-1", fechaIngreso: "2024-03-15", ultimaMarcacion: "2024-05-01", activo: true, fechaBaja: null };

  it("una marcación anterior adelanta el ingreso si no es oficial", () => {
    const c = cambiosTrabajadores([filaAsistencia], new Map([["11111111-1", guardado]]));
    expect(c[0].datos.fechaIngreso).toBe("2024-01-10");
  });

  it("no cambia el ingreso oficial", () => {
    const c = cambiosTrabajadores([filaAsistencia], new Map([["11111111-1", { ...guardado, fechaIngresoOficial: true }]]));
    expect(c).toEqual([]);
  });
});
