import type { Metadata } from "next";
import { PantallaConsulta } from "@/components/consulta/pantalla-consulta";
import { Encabezado } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Consulta" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Consulta" descripcion="Detalle por trabajador y día, con filtros." />
      <PantallaConsulta />
    </>
  );
}
