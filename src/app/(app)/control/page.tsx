import type { Metadata } from "next";
import { PantallaControl } from "@/components/control/pantalla-control";
import { Encabezado } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Control" };

export default function Pagina() {
  return (
    <>
      <Encabezado
        titulo="Control"
        descripcion="Asistencia del mes por trabajador. Toca una celda para ver el detalle del día."
      />
      <PantallaControl />
    </>
  );
}
