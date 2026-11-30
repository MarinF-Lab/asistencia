"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfigFeriados } from "./feriados";
import { ConfigRecargo } from "./recargo";
import { ConfigTipos } from "./tipos";
import { ConfigUsuarios } from "./usuarios";

export function PantallaConfiguracion() {
  return (
    <Tabs defaultValue="usuarios">
      <div className="overflow-x-auto overflow-y-hidden">
        <TabsList>
          <TabsTrigger value="usuarios">Usuarios</TabsTrigger>
          <TabsTrigger value="feriados">Feriados</TabsTrigger>
          <TabsTrigger value="recargo">Recargo 100%</TabsTrigger>
          <TabsTrigger value="tipos">Tipos de justificación</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="usuarios" className="pt-3">
        <ConfigUsuarios />
      </TabsContent>
      <TabsContent value="feriados" className="pt-3">
        <ConfigFeriados />
      </TabsContent>
      <TabsContent value="recargo" className="pt-3">
        <ConfigRecargo />
      </TabsContent>
      <TabsContent value="tipos" className="pt-3">
        <ConfigTipos />
      </TabsContent>
    </Tabs>
  );
}
