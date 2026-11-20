/** Exportación a PDF con jsPDF + jspdf-autotable (se carga solo al exportar). */
import type { Estado } from "@/lib/modelo/tipos";
import { textoCelda, type TablaExportable } from "./tablas";

/** Colores por estado (RGB) y código corto para la matriz de Control. */
const COLOR: Record<Estado, { fondo: [number, number, number]; texto: [number, number, number]; codigo: string }> = {
  Presente: { fondo: [16, 185, 129], texto: [255, 255, 255], codigo: "P" },
  "En turno": { fondo: [14, 165, 233], texto: [255, 255, 255], codigo: "T" },
  "Falta salida": { fondo: [252, 211, 77], texto: [69, 26, 3], codigo: "FS" },
  "Falta entrada": { fondo: [252, 211, 77], texto: [69, 26, 3], codigo: "FE" },
  Libre: { fondo: [228, 228, 231], texto: [82, 82, 91], codigo: "L" },
  Ausente: { fondo: [239, 68, 68], texto: [255, 255, 255], codigo: "A" },
  Justificado: { fondo: [139, 92, 246], texto: [255, 255, 255], codigo: "J" },
};

/** Descarga el PDF en el navegador. */
export async function descargarPdf(t: TablaExportable, modo: "matriz" | "lista") {
  const blob = new Blob([await generarPdf(t, modo)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${t.nombreArchivo}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Genera el PDF y lo devuelve como ArrayBuffer (útil para pruebas). */
export async function generarPdf(t: TablaExportable, modo: "matriz" | "lista"): Promise<ArrayBuffer> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const matriz = modo === "matriz";
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: matriz ? "legal" : "a4" });
  const ancho = doc.internal.pageSize.getWidth();

  doc.setFontSize(13);
  doc.text(t.titulo, 10, 12);
  doc.setFontSize(8);
  doc.setTextColor(90);
  t.subtitulo.forEach((s, i) => doc.text(s, 10, 17 + i * 3.6));
  doc.setTextColor(0);
  const inicio = 17 + t.subtitulo.length * 3.6 + 1;

  // En la matriz, las celdas de estado muestran el código (P, A, FS…) con su color.
  const cuerpo = t.filas.map((fila, i) =>
    fila.map((c, j) => {
      const e = t.estados?.[i]?.[j];
      return matriz && e ? COLOR[e].codigo : textoCelda(c);
    }),
  );
  const head = t.encabezado2 ? [t.encabezado, t.encabezado2] : [t.encabezado];
  const subtotales = new Set(t.subtotales ?? []);

  autoTable(doc, {
    head,
    body: cuerpo,
    startY: inicio,
    margin: { left: 6, right: 6 },
    theme: "grid",
    styles: { fontSize: matriz ? 5.5 : 7, cellPadding: matriz ? 0.6 : 1, overflow: "ellipsize", lineColor: 220, lineWidth: 0.1 },
    headStyles: { fillColor: [244, 244, 245], textColor: 30, fontStyle: "bold", halign: "center" },
    columnStyles: matriz
      ? { 0: { cellWidth: 16 }, 1: { cellWidth: 38 }, 2: { cellWidth: 18 }, 3: { cellWidth: 30 } }
      : { 0: { cellWidth: 50 }, 6: { cellWidth: 50 } },
    didParseCell: (d) => {
      if (d.section !== "body") return;
      const e = t.estados?.[d.row.index]?.[d.column.index];
      if (e) {
        if (matriz) {
          d.cell.styles.fillColor = COLOR[e].fondo;
          d.cell.styles.textColor = COLOR[e].texto;
          d.cell.styles.halign = "center";
          d.cell.styles.fontStyle = "bold";
        } else {
          d.cell.styles.textColor = COLOR[e].fondo[0] > 240 ? [146, 64, 14] : COLOR[e].fondo;
          d.cell.styles.fontStyle = "bold";
        }
      }
      if (matriz && d.column.index >= 4) d.cell.styles.halign = "center";
      if (subtotales.has(d.row.index)) {
        d.cell.styles.fillColor = [244, 244, 245];
        d.cell.styles.fontStyle = "bold";
      }
    },
    didDrawPage: () => {
      const pag = doc.getCurrentPageInfo().pageNumber;
      doc.setFontSize(7);
      doc.setTextColor(120);
      doc.text(`Página ${pag}`, ancho - 20, doc.internal.pageSize.getHeight() - 5);
      doc.setTextColor(0);
    },
  });

  if (matriz) {
    const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
    doc.setFontSize(7);
    let x = 10;
    for (const [estado, c] of Object.entries(COLOR)) {
      doc.setFillColor(...c.fondo);
      doc.rect(x, y - 2.5, 4, 3, "F");
      doc.text(`${c.codigo} = ${estado}`, x + 5, y);
      x += 30;
    }
  }

  return doc.output("arraybuffer");
}
