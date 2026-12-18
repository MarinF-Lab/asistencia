/** Exportación a PDF con jsPDF + jspdf-autotable (se carga solo al exportar). */
import { COLUMNAS_TOTALES } from "@/lib/estados/estados";
import type { Estado } from "@/lib/modelo/tipos";
import { textoCelda, type ModoPdf, type TablaExportable } from "./tablas";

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

/** Violeta del borde del día de ingreso (igual que en pantalla). */
const COLOR_INGRESO: [number, number, number] = [124, 58, 237];

const CODIGO_TOTAL: Record<string, string> = Object.fromEntries(COLUMNAS_TOTALES.map((c) => [c.titulo, c.codigo]));

/** Ancho (mm) de las columnas fijas de la matriz con letra de 9 pt; se escala con la letra. */
const ANCHO_FIJA: Record<string, number> = { RUT: 24, Nombre: 64, Área: 30, Supervisor: 56 };
const MARGEN = 7;
const FORMATOS: { nombre: "a4" | "legal"; ancho: number }[] = [
  { nombre: "a4", ancho: 297 },
  { nombre: "legal", ancho: 355.6 },
];

interface Disposicion {
  formato: "a4" | "legal";
  letra: number;
  anchos: number[];
}

/**
 * Elige la letra más grande (hasta 10 pt) con la que la matriz cabe a lo ancho,
 * probando primero A4 horizontal y luego oficio (legal) horizontal.
 */
export function disponerMatriz(encabezado: string[], columnasFijas: number): Disposicion {
  const nDias = encabezado.length - columnasFijas - COLUMNAS_TOTALES.length - 1;
  for (let letra = 10; letra >= 6; letra -= 0.5) {
    const k = letra / 9;
    const anchos = [
      ...encabezado.slice(0, columnasFijas).map((h) => (ANCHO_FIJA[h] ?? 30) * k),
      ...Array(nDias).fill(Math.max(6, letra * 0.72)),
      ...COLUMNAS_TOTALES.map(() => Math.max(6.5, 8 * k)),
      14 * k,
    ];
    const total = anchos.reduce((a, b) => a + b, 0);
    for (const f of FORMATOS) if (total <= f.ancho - 2 * MARGEN) return { formato: f.nombre, letra, anchos };
  }
  // No cabe ni con la letra mínima: oficio con letra mínima (las columnas se ajustan solas).
  return { formato: "legal", letra: 6, anchos: [] };
}

/** Ancho (mm) de las columnas fijas de la matriz de horas con letra de 9 pt. */
const ANCHO_FIJA_DIAS: Record<string, number> = { Ficha: 13, Trabajador: 62 };
/** Hasta cuánto crece la columna del nombre (9 pt) si sobra espacio, para que quepa completo. */
const ANCHO_MAX_NOMBRE = 82;
/** Columnas finales de la matriz de horas: 50%, 100% y Total. */
const FINALES_DIAS = 3;

/**
 * Igual que disponerMatriz, para las horas por día. Las columnas de días dejan espacio para un
 * total como "150,5" en negrita. Si no cabe ni con 7 pt, `cabe` es false y se divide en páginas.
 */
export function disponerDias(encabezado: string[], columnasFijas: number): Disposicion & { cabe: boolean } {
  const nDias = encabezado.length - columnasFijas - FINALES_DIAS;
  const anchosCon = (letra: number) => [
    ...encabezado.slice(0, columnasFijas).map((h) => ((ANCHO_FIJA_DIAS[h] ?? 30) * letra) / 9),
    ...Array<number>(nDias).fill(letra * 1.03),
    ...Array<number>(FINALES_DIAS).fill(letra * 1.2),
  ];
  for (let letra = 9; letra >= 7; letra -= 0.5) {
    const anchos = anchosCon(letra);
    const total = anchos.reduce((a, b) => a + b, 0);
    for (const f of FORMATOS) {
      // 0,1 mm de holgura: los decimales no deben pasarse del margen.
      const libre = f.ancho - 2 * MARGEN - total - 0.1;
      if (libre < 0) continue;
      const nombre = columnasFijas - 1;
      anchos[nombre] = Math.max(anchos[nombre], Math.min((ANCHO_MAX_NOMBRE * letra) / 9, anchos[nombre] + libre));
      return { formato: f.nombre, letra, anchos, cabe: true };
    }
  }
  return { formato: "legal", letra: 8, anchos: anchosCon(8), cabe: false };
}

/** Descarga el PDF en el navegador. */
export async function descargarPdf(t: TablaExportable, modo: ModoPdf) {
  const blob = new Blob([await generarPdf(t, modo)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${t.nombreArchivo}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Genera el PDF y lo devuelve como ArrayBuffer (útil para pruebas). */
export async function generarPdf(t: TablaExportable, modo: ModoPdf): Promise<ArrayBuffer> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const matriz = modo === "matriz";
  const fijas = t.columnasFijas ?? 4;
  const dias = modo === "dias" ? disponerDias(t.encabezado, fijas) : null;
  const disp = dias ?? (matriz ? disponerMatriz(t.encabezado, fijas) : null);
  const letra = disp?.letra ?? 8.5;

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: disp?.formato ?? "a4" });
  const ancho = doc.internal.pageSize.getWidth();

  doc.setFontSize(15);
  doc.text(t.titulo, MARGEN, 13);
  doc.setFontSize(9);
  doc.setTextColor(90);
  t.subtitulo.forEach((s, i) => doc.text(s, MARGEN, 19 + i * 4.2));
  doc.setTextColor(0);
  const inicio = 19 + t.subtitulo.length * 4.2 + 1;

  // En la matriz, las celdas de estado muestran el código (P, A, FS…) con su color,
  // y los totales usan el código en el encabezado para ahorrar ancho.
  const cuerpo = t.filas.map((fila, i) =>
    fila.map((c, j) => {
      const e = t.estados?.[i]?.[j];
      return matriz && e ? COLOR[e].codigo : textoCelda(c);
    }),
  );
  const enc1 = matriz ? t.encabezado.map((h) => CODIGO_TOTAL[h] ?? h) : t.encabezado;
  const head = t.encabezado2 ? [enc1, t.encabezado2] : [enc1];
  const subtotales = new Set(t.subtotales ?? []);
  const numericas = new Set(t.numericas ?? []);
  const columnas = disp
    ? disp.anchos.map((w, i) => [i, { cellWidth: w }])
    : Object.entries(t.anchosPdf ?? { 0: 55, 6: 55 }).map(([i, w]) => [i, { cellWidth: w }]);

  autoTable(doc, {
    head,
    body: cuerpo,
    startY: inicio,
    margin: { left: MARGEN, right: MARGEN, bottom: 12 },
    // Las columnas tienen ancho fijo: la tabla ocupa justo lo que suman, aunque sobre espacio.
    ...(dias?.cabe ? { tableWidth: dias.anchos.reduce((a, b) => a + b, 0) } : {}),
    // Si hay demasiados días para una página, siguen en otra repitiendo ficha y nombre.
    ...(dias && !dias.cabe ? { horizontalPageBreak: true, horizontalPageBreakRepeat: Array.from({ length: fijas }, (_, i) => i) } : {}),
    theme: "grid",
    styles: {
      fontSize: letra,
      cellPadding: dias ? { horizontal: letra * 0.06, vertical: letra * 0.11 } : matriz ? Math.max(0.6, letra * 0.11) : 1.3,
      overflow: "ellipsize",
      lineColor: 215,
      lineWidth: 0.1,
      valign: "middle",
    },
    headStyles: { fillColor: [244, 244, 245], textColor: 30, fontStyle: "bold", halign: "center", ...(dias ? { fontSize: letra * 0.85 } : {}) },
    columnStyles: Object.fromEntries(columnas),
    didParseCell: (d) => {
      if (d.section === "head" && (matriz || numericas.size > 0) && d.column.index < fijas) d.cell.styles.halign = "left";
      // En los reportes de horas, un nombre largo pasa a otra línea: cortado podría confundirse con otro.
      if (numericas.size > 0 && d.column.index < fijas) d.cell.styles.overflow = "linebreak";
      if (numericas.has(d.column.index)) {
        d.cell.styles.halign = "right";
        // Un número nunca se abrevia con puntos suspensivos.
        d.cell.styles.overflow = "visible";
      }
      if (d.section !== "body") return;
      const e = t.estados?.[d.row.index]?.[d.column.index];
      if (e) {
        if (matriz) {
          d.cell.styles.fillColor = COLOR[e].fondo;
          d.cell.styles.textColor = COLOR[e].texto;
          d.cell.styles.fontStyle = "bold";
        } else {
          d.cell.styles.textColor = COLOR[e].fondo[0] > 240 ? [146, 64, 14] : COLOR[e].fondo;
          d.cell.styles.fontStyle = "bold";
        }
      }
      if (matriz && d.column.index >= fijas) d.cell.styles.halign = "center";
      if (subtotales.has(d.row.index)) {
        d.cell.styles.fillColor = [244, 244, 245];
        d.cell.styles.fontStyle = "bold";
      }
    },
    // Día de ingreso: borde violeta grueso alrededor de la celda.
    didDrawCell: (d) => {
      if (d.section !== "body" || !t.ingreso?.[d.row.index]?.[d.column.index]) return;
      doc.setDrawColor(...COLOR_INGRESO);
      doc.setLineWidth(0.7);
      doc.rect(d.cell.x + 0.35, d.cell.y + 0.35, d.cell.width - 0.7, d.cell.height - 0.7, "S");
      doc.setDrawColor(0);
      doc.setLineWidth(0.1);
    },
    didDrawPage: () => {
      const pag = doc.getCurrentPageInfo().pageNumber;
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`Página ${pag}`, ancho - MARGEN - 14, doc.internal.pageSize.getHeight() - 5);
      doc.setTextColor(0);
    },
  });

  const hayIngreso = !!t.ingreso?.some((f) => f.some(Boolean));
  if (matriz) {
    let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
    if (y > doc.internal.pageSize.getHeight() - 14) {
      doc.addPage();
      y = 15;
    }
    doc.setFontSize(9);
    let x = MARGEN;
    const leyenda = [
      ...Object.entries(COLOR).map(([estado, c]) => ({ texto: `${c.codigo} = ${estado}`, fondo: c.fondo as [number, number, number] | null })),
      ...(hayIngreso ? [{ texto: "Día de ingreso", fondo: null, borde: true }] : []),
      { texto: "Totales: P = presentes, M = medias (falta entrada o salida), A = ausentes; Horas = horas trabajadas", fondo: null },
    ] as { texto: string; fondo: [number, number, number] | null; borde?: boolean }[];
    for (const l of leyenda) {
      const w = doc.getTextWidth(l.texto) + (l.fondo || l.borde ? 6 : 0) + 6;
      if (x + w > ancho - MARGEN) {
        x = MARGEN;
        y += 5;
      }
      if (l.fondo) {
        doc.setFillColor(...l.fondo);
        doc.rect(x, y - 3, 4, 4, "F");
        doc.text(l.texto, x + 5.5, y);
      } else if (l.borde) {
        doc.setDrawColor(...COLOR_INGRESO);
        doc.setLineWidth(0.7);
        doc.rect(x + 0.35, y - 2.65, 3.3, 3.3, "S");
        doc.setDrawColor(0);
        doc.setLineWidth(0.1);
        doc.text(l.texto, x + 5.5, y);
      } else doc.text(l.texto, x, y);
      x += w;
    }
  }

  return doc.output("arraybuffer");
}
