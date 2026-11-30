"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { puedeJustificar } from "@/lib/auth/permisos";
import { useSesion } from "@/lib/auth/sesion";
import { HorariosHE } from "./horarios-he";
import { ImportarPlantillaHE } from "./importar-plantilla-he";
import { RegistroHE } from "./registro-he";
import { SugerenciasHE } from "./sugerencias-he";
import { TarifasYRecargo } from "./tarifas-he";

export function PantallaHorasExtras() {
  const { usuario } = useSesion();
  if (!usuario) return null;
  // Consulta solo mira el registro; supervisores también revisan sugerencias de su equipo.
  if (!puedeJustificar(usuario.rol)) return <RegistroHE />;
  const admin = usuario.rol === "admin";
  return (
    <Tabs defaultValue="registro">
      <div className="overflow-x-auto overflow-y-hidden">
        <TabsList>
          <TabsTrigger value="registro">Registro</TabsTrigger>
          <TabsTrigger value="sugerencias">Sugerencias</TabsTrigger>
          {admin && <TabsTrigger value="horarios">Horarios</TabsTrigger>}
          {admin && <TabsTrigger value="importar">Importar plantilla</TabsTrigger>}
          {admin && <TabsTrigger value="tarifas">Tarifas y recargo</TabsTrigger>}
        </TabsList>
      </div>
      <TabsContent value="registro" className="pt-3">
        <RegistroHE />
      </TabsContent>
      <TabsContent value="sugerencias" className="pt-3">
        <SugerenciasHE />
      </TabsContent>
      {admin && (
        <>
          <TabsContent value="horarios" className="pt-3">
            <HorariosHE />
          </TabsContent>
          <TabsContent value="importar" className="pt-3">
            <ImportarPlantillaHE />
          </TabsContent>
          <TabsContent value="tarifas" className="pt-3">
            <TarifasYRecargo />
          </TabsContent>
        </>
      )}
    </Tabs>
  );
}
