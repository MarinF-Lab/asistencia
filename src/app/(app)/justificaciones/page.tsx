import { Suspense } from "react";
import type { Metadata } from "next";
import { PantallaJustificaciones } from "@/components/justificaciones/pantalla-justificaciones";
import { Encabezado } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Justificaciones" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Justificaciones" descripcion="Ausencias y faltas de marca justificadas." />
      <Suspense>
        <PantallaJustificaciones />
      </Suspense>
    </>
  );
}
