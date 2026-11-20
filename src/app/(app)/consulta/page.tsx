import type { Metadata } from "next";
import { Encabezado, EnConstruccion } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Consulta" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Consulta" descripcion="Detalle por trabajador y día, con filtros." />
      <EnConstruccion
        fase={5}
        detalle="Una fila por trabajador y día con estado, justificación, entrada, salida y horas; filtros por supervisor, área, estado, trabajador y fechas."
      />
    </>
  );
}
