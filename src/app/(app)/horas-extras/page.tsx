import type { Metadata } from "next";
import { PantallaHorasExtras } from "@/components/horas-extras/pantalla-horas-extras";
import { Encabezado } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Horas extras" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Horas extras" descripcion="Registro de horas extras al 50% y al 100%, con su valor según la tarifa de cada trabajador." />
      <PantallaHorasExtras />
    </>
  );
}