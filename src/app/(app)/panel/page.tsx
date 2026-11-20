import type { Metadata } from "next";
import { PantallaPanel } from "@/components/panel/pantalla-panel";
import { Encabezado } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Panel" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Panel" descripcion="Resumen de asistencia de hoy y del mes." />
      <PantallaPanel />
    </>
  );
}
