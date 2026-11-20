"use client";

import type { ReactNode } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ErrorFila, FilaImportada } from "@/lib/importacion/interpretar";
import type { PlanImportacion } from "@/lib/importacion/plan";
import { formatearFecha } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import type { Hora } from "@/lib/modelo/tipos";

const MAX_FILAS = 300;
export const hhmm = (h: Hora | null) => (h ? h.slice(0, 5) : "—");

/** Hora de salida con "+1" si cae al día siguiente (turno nocturno). */
export function salida(m: { fecha: string; fechaSalida: string | null; horaSalida: Hora | null }) {
  const extra = m.horaSalida && m.fechaSalida && m.fechaSalida > m.fecha ? " +1" : "";
  return hhmm(m.horaSalida) + extra;
}

function Tabla({ cabeceras, children, total }: { cabeceras: string[]; children: ReactNode; total: number }) {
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
      {total > MAX_FILAS && (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
          Mostrando {MAX_FILAS} de {total.toLocaleString("es-CL")} filas.
        </p>
      )}
    </div>
  );
}

export function Vacio({ texto }: { texto: string }) {
  return <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{texto}</p>;
}

export function TablaNuevas({ filas }: { filas: FilaImportada[] }) {
  if (!filas.length) return <Vacio texto="No hay marcaciones nuevas en este archivo." />;
  return (
    <Tabla cabeceras={["Trabajador", "RUT", "Fecha", "Entrada", "Salida"]} total={filas.length}>
      {filas.slice(0, MAX_FILAS).map((f) => (
        <TableRow key={`${f.rut}_${f.fecha}_${f.fila}`}>
          <TableCell className="max-w-56 truncate font-medium">{f.nombre}</TableCell>
          <TableCell className="whitespace-nowrap tabular-nums">{formatearRut(f.rut)}</TableCell>
          <TableCell className="tabular-nums">{formatearFecha(f.fecha)}</TableCell>
          <TableCell className="tabular-nums">{hhmm(f.horaEntrada)}</TableCell>
          <TableCell className="whitespace-nowrap tabular-nums">{salida(f)}</TableCell>
        </TableRow>
      ))}
    </Tabla>
  );
}

export function TablaActualizadas({ items }: { items: PlanImportacion["actualizadas"] }) {
  if (!items.length) return <Vacio texto="Ninguna marcación guardada cambia con este archivo." />;
  return (
    <Tabla cabeceras={["Trabajador", "Fecha", "Antes", "Ahora"]} total={items.length}>
      {items.slice(0, MAX_FILAS).map(({ id, fila, antes }) => (
        <TableRow key={id}>
          <TableCell className="max-w-56 truncate font-medium">{fila.nombre}</TableCell>
          <TableCell className="tabular-nums">{formatearFecha(fila.fecha)}</TableCell>
          <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
            {hhmm(antes.horaEntrada)} – {salida(antes)}
          </TableCell>
          <TableCell className="whitespace-nowrap tabular-nums font-medium">
            {hhmm(fila.horaEntrada)} – {salida(fila)}
          </TableCell>
        </TableRow>
      ))}
    </Tabla>
  );
}

export function TablaErrores({ errores }: { errores: ErrorFila[] }) {
  if (!errores.length) return <Vacio texto="Todas las filas se leyeron correctamente." />;
  return (
    <Tabla cabeceras={["Fila", "RUT", "Nombre", "Problema"]} total={errores.length}>
      {errores.slice(0, MAX_FILAS).map((e) => (
        <TableRow key={e.fila}>
          <TableCell className="tabular-nums">{e.fila}</TableCell>
          <TableCell className="whitespace-nowrap">{e.rut || "—"}</TableCell>
          <TableCell className="max-w-56 truncate">{e.nombre || "—"}</TableCell>
          <TableCell className="text-destructive">{e.motivo}</TableCell>
        </TableRow>
      ))}
    </Tabla>
  );
}
