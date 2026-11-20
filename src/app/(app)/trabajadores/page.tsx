import type { Metadata } from "next";
import { Encabezado, EnConstruccion } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Trabajadores" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Trabajadores" descripcion="Listado y ficha de cada trabajador." />
      <EnConstruccion
        fase={5}
        detalle="Listado, ficha individual con historial y porcentaje de asistencia."
      />
    </>
  );
}
