"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfigFeriados } from "./feriados";
import { ConfigTipos } from "./tipos";
import { ConfigUsuarios } from "./usuarios";

export function PantallaConfiguracion() {
  return (
    <Tabs defaultValue="usuarios">
      <TabsList>
        <TabsTrigger value="usuarios">Usuarios</TabsTrigger>
        <TabsTrigger value="feriados">Feriados</TabsTrigger>
        <TabsTrigger value="tipos">Tipos de justificación</TabsTrigger>
      </TabsList>
      <TabsContent value="usuarios" className="pt-3">
        <ConfigUsuarios />
      </TabsContent>
      <TabsContent value="feriados" className="pt-3">
        <ConfigFeriados />
      </TabsContent>
      <TabsContent value="tipos" className="pt-3">
        <ConfigTipos />
      </TabsContent>
    </Tabs>
  );
}
