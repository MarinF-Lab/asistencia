import type { Metadata } from "next";
import { Encabezado, EnConstruccion } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Justificaciones" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Justificaciones" descripcion="Ausencias y faltas de marca justificadas." />
      <EnConstruccion
        fase={5}
        detalle="Listado con búsqueda y formulario para justificar uno o varios días a uno o varios trabajadores."
      />
    </>
  );
}
