"use client";

import { useState } from "react";
import { FileDown, FileSpreadsheet, Loader2 } from "lucide-react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSesion, type UsuarioSesion } from "@/lib/auth/sesion";
import { db } from "@/lib/firebase/cliente";
import { COL } from "@/lib/modelo/colecciones";
import type { TablaExportable } from "@/lib/exportar/tablas";

/** Genera y descarga el archivo, y deja registro en la auditoría. */
export async function exportarArchivo(
  tipo: "excel" | "pdf",
  tabla: TablaExportable,
  modoPdf: "matriz" | "lista",
  usuario: UsuarioSesion | null,
) {
  if (tipo === "excel") {
    const { descargarExcel } = await import("@/lib/exportar/excel");
    descargarExcel(tabla);
  } else {
    const { descargarPdf } = await import("@/lib/exportar/pdf");
    await descargarPdf(tabla, modoPdf);
  }
  if (usuario)
    addDoc(collection(db(), COL.auditoria), {
      accion: "exportar",
      uid: usuario.uid,
      usuarioNombre: usuario.nombre,
      fecha: serverTimestamp(),
      detalle: `Exportó a ${tipo === "excel" ? "Excel" : "PDF"}: ${tabla.titulo} (${tabla.subtitulo.slice(0, -1).join("; ")}).`.slice(0, 2000),
    }).catch((e) => console.error("No se registró la exportación en la auditoría", e));
}

/**
 * Botones Excel / PDF. `armar` construye la tabla con los filtros aplicados en ese momento.
 * Si se pasa `alPdf`, el botón PDF lo llama (p. ej. para abrir una ventana de configuración).
 */
export function BotonesExportar({
  armar,
  modoPdf,
  deshabilitado,
  alPdf,
}: {
  armar: () => TablaExportable;
  modoPdf: "matriz" | "lista";
  deshabilitado?: boolean;
  alPdf?: () => void;
}) {
  const { usuario } = useSesion();
  const [ocupado, setOcupado] = useState<"excel" | "pdf" | null>(null);

  async function exportar(tipo: "excel" | "pdf") {
    setOcupado(tipo);
    try {
      await exportarArchivo(tipo, armar(), modoPdf, usuario);
    } catch (e) {
      console.error(e);
      toast.error("No se pudo generar el archivo.");
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="flex gap-2">
      <Button variant="outline" size="sm" disabled={deshabilitado || !!ocupado} onClick={() => exportar("excel")}>
        {ocupado === "excel" ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />} Excel
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={deshabilitado || !!ocupado}
        onClick={() => (alPdf ? alPdf() : exportar("pdf"))}
      >
        {ocupado === "pdf" ? <Loader2 className="animate-spin" /> : <FileDown />} PDF
      </Button>
    </div>
  );
}

/** Fecha y hora de Chile para el pie "Generado: …". */
export function marcaGenerado(nombre: string) {
  const ahora = new Intl.DateTimeFormat("es-CL", {
    timeZone: "America/Santiago",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date());
  return `${ahora} por ${nombre}`;
}
