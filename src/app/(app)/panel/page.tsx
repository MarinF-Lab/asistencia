import type { Metadata } from "next";
import { Encabezado, EnConstruccion } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Panel" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Panel" descripcion="Resumen de asistencia de hoy y del período." />
      <EnConstruccion
        fase={5}
        detalle="Tarjetas con los totales de hoy (presentes, en turno, ausentes, faltas de marca, justificados) y gráfico de asistencia diaria."
      />
    </>
  );
}
