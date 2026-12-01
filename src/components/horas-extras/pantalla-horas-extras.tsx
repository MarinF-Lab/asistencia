"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { puedeJustificar } from "@/lib/auth/permisos";
import { useSesion } from "@/lib/auth/sesion";
import { ImportarPlantillaHE } from "./importar-plantilla-he";
import { RegistroHE } from "./registro-he";
import { ReportesHE } from "./reportes-he";
import { SugerenciasHE } from "./sugerencias-he";

/** Los horarios y tarifas están en Trabajadores; la regla del 100%, en Configuración. */
export function PantallaHorasExtras() {
  const { usuario } = useSesion();
  if (!usuario) return null;
  // Consulta solo mira el registro y los reportes; supervisores también revisan sugerencias de su equipo.
  const conSugerencias = puedeJustificar(usuario.rol);
  const admin = usuario.rol === "admin";
  return (
    <Tabs defaultValue="registro">
      <div className="overflow-x-auto overflow-y-hidden">
        <TabsList>
          <TabsTrigger value="registro">Registro</TabsTrigger>
          {conSugerencias && <TabsTrigger value="sugerencias">Sugerencias</TabsTrigger>}
          <TabsTrigger value="reportes">Reportes</TabsTrigger>
          {admin && <TabsTrigger value="importar">Importar plantilla</TabsTrigger>}
        </TabsList>
      </div>
      <TabsContent value="registro" className="pt-3">
        <RegistroHE />
      </TabsContent>
      {conSugerencias && (
        <TabsContent value="sugerencias" className="pt-3">
          <SugerenciasHE />
        </TabsContent>
      )}
      <TabsContent value="reportes" className="pt-3">
        <ReportesHE />
      </TabsContent>
      {admin && (
        <TabsContent value="importar" className="pt-3">
          <ImportarPlantillaHE />
        </TabsContent>
      )}
    </Tabs>
  );
}
