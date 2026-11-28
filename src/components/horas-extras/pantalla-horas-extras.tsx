"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSesion } from "@/lib/auth/sesion";
import { ImportarPlantillaHE } from "./importar-plantilla-he";
import { RegistroHE } from "./registro-he";
import { TarifasYRecargo } from "./tarifas-he";

export function PantallaHorasExtras() {
  const { usuario } = useSesion();
  if (!usuario) return null;
  if (usuario.rol !== "admin") return <RegistroHE />;
  return (
    <Tabs defaultValue="registro">
      <div className="overflow-x-auto">
        <TabsList>
          <TabsTrigger value="registro">Registro</TabsTrigger>
          <TabsTrigger value="importar">Importar plantilla</TabsTrigger>
          <TabsTrigger value="tarifas">Tarifas y recargo</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="registro" className="pt-3">
        <RegistroHE />
      </TabsContent>
      <TabsContent value="importar" className="pt-3">
        <ImportarPlantillaHE />
      </TabsContent>
      <TabsContent value="tarifas" className="pt-3">
        <TarifasYRecargo />
      </TabsContent>
    </Tabs>
  );
}
