import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UsuarioSesion } from "@/lib/auth/sesion";

type Op = { tipo: "set" | "update" | "delete"; col: string; id?: string; datos?: Record<string, unknown> };
const lotes = vi.hoisted(() => [] as unknown[][]);

// Base de datos simulada: solo anota las operaciones de cada lote confirmado.
vi.mock("@/lib/firebase/cliente", () => ({ db: () => ({}) }));
vi.mock("firebase/firestore", () => ({
  collection: (_db: unknown, col: string) => ({ col }),
  doc: (a: { col?: string }, col?: string, id?: string) => (a.col ? { col: a.col } : { col, id }),
  serverTimestamp: () => "ahora",
  writeBatch: () => {
    const ops: unknown[] = [];
    return {
      set: (ref: object, datos: object) => ops.push({ tipo: "set", ...ref, datos }),
      update: (ref: object, datos: object) => ops.push({ tipo: "update", ...ref, datos }),
      delete: (ref: object) => ops.push({ tipo: "delete", ...ref }),
      commit: async () => void lotes.push(ops),
    };
  },
}));

import { aplicarPlantilla, type DatosHE, type EliminadaHE } from "./servicio";

const usuario = { uid: "u1", nombre: "Admin", rol: "admin" } as UsuarioSesion;
const base = {
  rut: "11111111-1", nombre: "JUAN PEREZ SOTO", fecha: "2026-11-02", horas50: 2, horas100: 0,
  faena: "VARIOS", cultivo: "AGRICOLA", cargo: "JORNAL", entrada: null, salida: null,
};
const nuevas = (n: number) =>
  Array.from({ length: n }, (): DatosHE => ({ ...base, supervisor: "X", area: "FUNDO", observacion: "", origen: "plantilla" }));
const eliminar = (n: number) => Array.from({ length: n }, (_, i): EliminadaHE => ({ ...base, id: `e${i}`, origen: "plantilla" }));

describe("aplicarPlantilla", () => {
  beforeEach(() => void (lotes.length = 0));

  it.each([
    ["un solo lote", 2, 1],
    ["el corte cae entre los eliminados", 496, 10],
    ["el corte cae justo antes de los eliminados", 498, 10],
    ["eliminados en varios lotes", 10, 1200],
  ])("elimina al final y deja en la auditoría lo eliminado: %s", async (_caso, nNuevas, nEliminar) => {
    await aplicarPlantilla(usuario, nuevas(nNuevas), [], "resumen", undefined, { eliminar: eliminar(nEliminar) });
    const porLote = lotes as Op[][];
    for (const lote of porLote) {
      expect(lote.length).toBeLessThanOrEqual(500);
      // Cada lote que elimina audita exactamente lo que elimina.
      const borrados = lote.filter((o) => o.tipo === "delete").map((o) => o.id);
      const auditados = lote
        .filter((o) => o.col === "auditoria" && o.datos?.accion === "horasExtras.eliminar")
        .flatMap((o) => (o.datos!.datos as { eliminadas: EliminadaHE[] }).eliminadas.map((e) => e.id));
      expect(auditados).toEqual(borrados);
    }
    const datos = porLote.flat().filter((o) => o.col === "horasExtras").map((o) => o.tipo);
    expect(datos).toEqual([...Array(nNuevas).fill("set"), ...Array(nEliminar).fill("delete")]);
    expect(porLote.flat().filter((o) => o.datos?.detalle === "resumen")).toHaveLength(1);
  });

  it("al actualizar una ficha no reescribe los valores de la tarifa, y lo deja en la auditoría", async () => {
    const fichas = [{ rut: "11111111-1", nombre: "JUAN PEREZ SOTO", antes: "1104", despues: "55" }];
    await aplicarPlantilla(usuario, [], [], "resumen", undefined, { fichas });
    const ops = (lotes as Op[][]).flat();
    expect(ops.filter((o) => o.col === "tarifas")).toEqual([
      { tipo: "update", col: "tarifas", id: "11111111-1", datos: { ficha: "55", actualizadoEn: "ahora" } },
    ]);
    expect(ops.filter((o) => o.col === "horasExtras")).toEqual([]);
    expect(ops.find((o) => o.col === "auditoria")!.datos!.datos).toMatchObject({ fichas });
  });

  it("sin nada que eliminar, no elimina ni audita eliminaciones", async () => {
    await aplicarPlantilla(usuario, nuevas(3), [], "resumen");
    const ops = (lotes as Op[][]).flat();
    expect(ops.some((o) => o.tipo === "delete" || o.datos?.accion === "horasExtras.eliminar")).toBe(false);
  });
});
