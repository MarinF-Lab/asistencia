import type { Metadata } from "next";
import { Encabezado, EnConstruccion } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Importar" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Importar" descripcion="Carga diaria del archivo del control de acceso." />
      <EnConstruccion
        fase={3}
        detalle="Subir el archivo .xls, .xlsx o .csv, revisar filas nuevas, duplicadas y con errores, y confirmar la carga."
      />
    </>
  );
}
