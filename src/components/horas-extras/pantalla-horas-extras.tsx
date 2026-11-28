"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSesion } from "@/lib/auth/sesion";
import { RegistroHE } from "./registro-he";
import { TarifasYRecargo } from "./tarifas-he";

export function PantallaHorasExtras() {
  const { usuario } = useSesion();
  if (!usuario) return null;
  if (usuario.rol !== "admin") return <RegistroHE />;
  return (
    <Tabs defaultValue="registro">
      <TabsList>
        <TabsTrigger value="registro">Registro</TabsTrigger>
        <TabsTrigger value="tarifas">Tarifas y recargo</TabsTrigger>
      </TabsList>
      <TabsContent value="registro" className="pt-3">
        <RegistroHE />
      </TabsContent>
      <TabsContent value="tarifas" className="pt-3">
        <TarifasYRecargo />
      </TabsContent>
    </Tabs>
  );
}
