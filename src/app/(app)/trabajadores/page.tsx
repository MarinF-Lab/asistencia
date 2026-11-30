import type { Metadata } from "next";
import { Encabezado } from "@/components/shell/encabezado";
import { PantallaTrabajadores } from "@/components/trabajadores/pantalla-trabajadores";

export const metadata: Metadata = { title: "Trabajadores" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Trabajadores" descripcion="Datos de cada trabajador, con su horario y asistencia." />
      <PantallaTrabajadores />
    </>
  );
}
