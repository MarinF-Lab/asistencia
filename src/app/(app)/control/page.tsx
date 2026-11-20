import type { Metadata } from "next";
import { Encabezado, EnConstruccion } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Control" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Control" descripcion="Matriz mensual de asistencia por trabajador." />
      <EnConstruccion
        fase={4}
        detalle="Trabajadores en filas, un día por columna con el color del estado, columnas y encabezado fijos y totales por trabajador."
      />
    </>
  );
}
