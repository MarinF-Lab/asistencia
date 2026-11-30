import type { Metadata } from "next";
import { PantallaConfiguracion } from "@/components/configuracion/pantalla-configuracion";
import { Encabezado } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Configuración" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Configuración" descripcion="Usuarios, feriados, recargo de horas extras y tipos de justificación." />
      <PantallaConfiguracion />
    </>
  );
}
