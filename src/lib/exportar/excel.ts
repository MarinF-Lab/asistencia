/** Exportación a Excel (.xlsx) con SheetJS. */
import { utils, write, type CellObject, type WorkSheet } from "xlsx";
import { esHoras, type TablaExportable } from "./tablas";

function hoja(t: TablaExportable): WorkSheet {
  const filasCabecera = [[t.titulo], ...t.subtitulo.map((s) => [s]), []];
  const enc = [t.encabezado, ...(t.encabezado2 ? [t.encabezado2] : [])];
  const cuerpo = t.filas.map((fila) =>
    fila.map((c): CellObject | string | number | null =>
      // Horas como tiempo de Excel (fracción de día) para que se puedan sumar.
      esHoras(c) ? { t: "n", v: c.minutos / 1440, z: "[h]:mm" } : c,
    ),
  );
  const ws = utils.aoa_to_sheet([...filasCabecera, ...enc, ...cuerpo] as unknown[][]);
  ws["!cols"] = t.encabezado.map((h, i) => {
    const largo = Math.max(h.length, ...t.filas.slice(0, 200).map((f) => String(esHoras(f[i]) ? "000:00" : (f[i] ?? "")).length));
    return { wch: Math.min(40, Math.max(4, largo + 1)) };
  });
  return ws;
}

/** Devuelve el .xlsx como ArrayBuffer (útil para pruebas). */
export function libroExcel(t: TablaExportable): ArrayBuffer {
  const libro = utils.book_new();
  utils.book_append_sheet(libro, hoja(t), t.nombreArchivo.startsWith("control") ? "Control" : "Consulta");
  return write(libro, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

/** Descarga el archivo en el navegador. */
export function descargarExcel(t: TablaExportable) {
  const blob = new Blob([libroExcel(t)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${t.nombreArchivo}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
