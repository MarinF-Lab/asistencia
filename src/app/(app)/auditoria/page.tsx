import type { Metadata } from "next";
import { PantallaAuditoria } from "@/components/auditoria/pantalla-auditoria";
import { Encabezado } from "@/components/shell/encabezado";

export const metadata: Metadata = { title: "Auditoría" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Auditoría" descripcion="Quién importó, justificó, editó o exportó, y cuándo." />
      <PantallaAuditoria />
    </>
  );
}