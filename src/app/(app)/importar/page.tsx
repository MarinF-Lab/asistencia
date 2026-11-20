import type { Metadata } from "next";
import { PantallaImportar } from "@/components/importar/pantalla-importar";
import { Encabezado } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Importar" };

export default function Pagina() {
  return (
    <>
      <Encabezado
        titulo="Importar"
        descripcion="Sube el archivo del control de acceso, revisa las filas nuevas, duplicadas y con errores, y confirma."
      />
      <PantallaImportar />
    </>
  );
}
