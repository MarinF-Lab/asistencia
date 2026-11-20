import type { Metadata } from "next";
import { Encabezado, EnConstruccion } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Configuración" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Configuración" descripcion="Feriados, tipos de justificación y usuarios." />
      <EnConstruccion
        fase={5}
        detalle="Edición de feriados y tipos de justificación, y creación de usuarios con su rol."
      />
    </>
  );
}
