import { Suspense } from "react";
import type { Metadata } from "next";
import { FichaTrabajador } from "@/components/trabajadores/ficha-trabajador";

export const metadata: Metadata = { title: "Ficha del trabajador" };

export default function Pagina() {
  return (
    <Suspense>
      <FichaTrabajador />
    </Suspense>
  );
}
