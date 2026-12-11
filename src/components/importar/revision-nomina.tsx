"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw, Users } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CambioFicha, FichaImportada, ResultadoNomina } from "@/lib/importacion/trabajadores";
import { formatearFecha } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import { TablaErrores } from "./tablas";

const n = (x: number) => x.toLocaleString("es-CL");
const MAX = 300;
const legible = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? formatearFecha(v) : v);

export interface RevisionNominaDatos {
  archivo: string;
  lectura: ResultadoNomina;
  cambios: CambioFicha[];
  sinCambios: number;
  sinFechaIngreso: FichaImportada[];
}

function Vacio({ texto }: { texto: string }) {
  return <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{texto}</p>;
}

/** Vista previa de la nómina de trabajadores antes de guardarla. */
export function RevisionNomina({
  datos,
  modoDemo,
  onConfirmar,
  onCancelar,
}: {
  datos: RevisionNominaDatos;
  modoDemo: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  const { archivo, lectura, cambios, sinCambios, sinFechaIngreso } = datos;
  const nuevos = cambios.filter((c) => c.nuevo);
  const actualizados = cambios.filter((c) => !c.nuevo);
  const errores = [
    ...lectura.errores,
    ...sinFechaIngreso.map((f) => ({ fila: f.fila, rut: f.rut, nombre: f.nombre, motivo: "Trabajador nuevo sin fecha de ingreso: no se crea" })),
  ];
  const advertencias = lectura.fichas.filter((f) => f.advertencias.length);
  const [pestana, setPestana] = useState(nuevos.length ? "nuevos" : "actualizados");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
        <div className="flex min-w-0 items-center gap-3">
          <Users className="size-8 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0">
            <p className="truncate font-medium">{archivo}</p>
            <p className="text-sm text-muted-foreground">
              Nómina de trabajadores · {n(lectura.fichas.length)} trabajadores en el archivo
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={onCancelar}>
          <RotateCcw aria-hidden /> Elegir otro archivo
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { id: "nuevos", titulo: "Nuevos", valor: nuevos.length, color: "text-emerald-700 bg-emerald-50 border-emerald-200" },
          { id: "actualizados", titulo: "Actualizados", valor: actualizados.length, color: "text-sky-700 bg-sky-50 border-sky-200" },
          { id: "sin", titulo: "Sin cambios", valor: sinCambios, color: "text-zinc-600 bg-zinc-50 border-zinc-200" },
          { id: "errores", titulo: "Con errores", valor: errores.length, color: "text-red-700 bg-red-50 border-red-200" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            disabled={t.id === "sin"}
            onClick={() => setPestana(t.id)}
            className={`rounded-lg border p-3 text-left ${t.color} ${pestana === t.id ? "ring-2 ring-current/30" : ""}`}
          >
            <span className="block text-2xl font-semibold tabular-nums">{n(t.valor)}</span>
            <span className="text-xs font-medium">{t.titulo}</span>
          </button>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        La fecha de ingreso de la nómina queda como oficial: la importación de asistencias ya no la cambia. Los
        trabajadores que no vienen en el archivo no se modifican, y un dato vacío en el archivo no borra lo guardado.
      </p>

      {modoDemo && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertTitle>Modo demostración</AlertTitle>
          <AlertDescription>Puedes revisar el archivo, pero no se guarda nada.</AlertDescription>
        </Alert>
      )}
      {!modoDemo && cambios.length === 0 && (
        <Alert>
          <CheckCircle2 aria-hidden />
          <AlertTitle>Todo ya estaba al día</AlertTitle>
          <AlertDescription>La nómina no trae trabajadores nuevos ni cambios.</AlertDescription>
        </Alert>
      )}
      {advertencias.length > 0 && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertTitle>{n(advertencias.length)} filas con advertencias (se importan igual)</AlertTitle>
          <AlertDescription>{[...new Set(advertencias.flatMap((f) => f.advertencias))].join(". ")}.</AlertDescription>
        </Alert>
      )}

      <Tabs value={pestana} onValueChange={(v) => setPestana(String(v))}>
        <TabsList>
          <TabsTrigger value="nuevos">Nuevos</TabsTrigger>
          <TabsTrigger value="actualizados">Actualizados</TabsTrigger>
          <TabsTrigger value="errores">Errores</TabsTrigger>
        </TabsList>
        <TabsContent value="nuevos">
          {nuevos.length === 0 ? (
            <Vacio texto="No hay trabajadores nuevos." />
          ) : (
            <TablaSimple cabeceras={["RUT", "Nombre", "Ingreso", "Área", "Supervisor", "Especialidad"]} total={nuevos.length}>
              {nuevos.slice(0, MAX).map((c) => (
                <TableRow key={c.rut}>
                  <TableCell className="whitespace-nowrap">{formatearRut(c.rut)}</TableCell>
                  <TableCell className="max-w-64 truncate">{c.nombre}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">{formatearFecha(c.datos.fechaIngreso as string)}</TableCell>
                  <TableCell className="max-w-40 truncate">{String(c.datos.area || "—")}</TableCell>
                  <TableCell className="max-w-48 truncate">{String(c.datos.supervisor ?? "")}</TableCell>
                  <TableCell className="max-w-48 truncate">{String(c.datos.especialidad ?? "")}</TableCell>
                </TableRow>
              ))}
            </TablaSimple>
          )}
        </TabsContent>
        <TabsContent value="actualizados">
          {actualizados.length === 0 ? (
            <Vacio texto="No hay trabajadores con cambios." />
          ) : (
            <TablaSimple cabeceras={["RUT", "Nombre", "Cambios"]} total={actualizados.length}>
              {actualizados.slice(0, MAX).map((c) => (
                <TableRow key={c.rut}>
                  <TableCell className="align-top whitespace-nowrap">{formatearRut(c.rut)}</TableCell>
                  <TableCell className="max-w-56 truncate align-top">{c.nombre}</TableCell>
                  <TableCell className="text-xs whitespace-normal">
                    {c.diferencias.length === 0
                      ? "Se marca la fecha de ingreso como oficial"
                      : c.diferencias.map((d) => (
                          <span key={d.campo} className="block">
                            <span className="font-medium">{d.campo}:</span>{" "}
                            <span className="text-muted-foreground line-through">{legible(d.antes) || "vacío"}</span> →{" "}
                            {legible(d.despues)}
                          </span>
                        ))}
                  </TableCell>
                </TableRow>
              ))}
            </TablaSimple>
          )}
        </TabsContent>
        <TabsContent value="errores">
          <TablaErrores errores={errores} />
        </TabsContent>
      </Tabs>

      <div className="sticky bottom-0 -mx-4 flex items-center gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:justify-end sm:gap-3 sm:px-6 lg:-mx-8 lg:px-8">
        <Button variant="outline" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button className="flex-1 sm:flex-none" onClick={onConfirmar} disabled={modoDemo || cambios.length === 0}>
          Confirmar ({n(cambios.length)} trabajadores)
        </Button>
      </div>
    </div>
  );
}

function TablaSimple({ cabeceras, total, children }: { cabeceras: string[]; total: number; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="max-h-[28rem] overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-muted/80 backdrop-blur">
            <TableRow>
              {cabeceras.map((c) => (
                <TableHead key={c} className="whitespace-nowrap">
                  {c}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>{children}</TableBody>
        </Table>
      </div>
      {total > MAX && (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
          Mostrando {MAX} de {n(total)} filas.
        </p>
      )}
    </div>
  );
}
