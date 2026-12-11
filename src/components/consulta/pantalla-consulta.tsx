"use client";

import { Fragment, useMemo, useState } from "react";
import { Loader2, SlidersHorizontal } from "lucide-react";
import { BotonesExportar, marcaGenerado } from "@/components/comunes/botones-exportar";
import { CamposIngreso } from "@/components/comunes/filtro-ingreso";
import { SelectorMultiple } from "@/components/comunes/selector-multiple";
import { tablaConsulta } from "@/lib/exportar/tablas";
import { InsigniaEstado, ORDEN_LEYENDA } from "@/components/estados/estado-visual";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { armarConsulta, opcionesFiltros, type Filtros } from "@/lib/consulta/filtros";
import { formatearHoras } from "@/lib/estados/estados";
import { useSesion } from "@/lib/auth/sesion";
import { usePeriodo } from "@/lib/datos/use-periodo";
import { formatearFecha, hoyISO } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import type { Estado } from "@/lib/modelo/tipos";

const hhmm = (h: string | null) => (h ? h.slice(0, 5) : "");

function PanelFiltros({
  filtros,
  setFiltros,
  opciones,
  esSupervisor,
}: {
  filtros: Filtros;
  setFiltros: (f: Filtros) => void;
  opciones: ReturnType<typeof opcionesFiltros>;
  esSupervisor: boolean;
}) {
  const hayFiltros =
    filtros.supervisores.length + filtros.areas.length + filtros.estados.length + filtros.ruts.length > 0 ||
    !!filtros.ingresoDesde ||
    !!filtros.ingresoHasta;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Desde</span>
          <Input
            type="date"
            value={filtros.desde}
            max={filtros.hasta}
            onChange={(e) => e.target.value && setFiltros({ ...filtros, desde: e.target.value })}
          />
        </label>
        <label className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Hasta</span>
          <Input
            type="date"
            value={filtros.hasta}
            min={filtros.desde}
            onChange={(e) => e.target.value && setFiltros({ ...filtros, hasta: e.target.value })}
          />
        </label>
      </div>
      {!esSupervisor && (
        <SelectorMultiple
          etiqueta="Supervisor"
          opciones={opciones.supervisores.map((s) => ({ valor: s, etiqueta: s }))}
          seleccion={filtros.supervisores}
          onChange={(supervisores) => setFiltros({ ...filtros, supervisores })}
        />
      )}
      <SelectorMultiple
        etiqueta="Área"
        buscable={false}
        opciones={opciones.areas.map((a) => ({ valor: a, etiqueta: a }))}
        seleccion={filtros.areas}
        onChange={(areas) => setFiltros({ ...filtros, areas })}
      />
      <SelectorMultiple
        etiqueta="Estado"
        buscable={false}
        opciones={ORDEN_LEYENDA.map((e) => ({ valor: e, etiqueta: e }))}
        seleccion={filtros.estados}
        onChange={(estados) => setFiltros({ ...filtros, estados: estados as Estado[] })}
      />
      <SelectorMultiple
        etiqueta="Trabajador"
        opciones={opciones.trabajadores.map((t) => ({ valor: t.rut, etiqueta: t.nombre, detalle: formatearRut(t.rut) }))}
        seleccion={filtros.ruts}
        onChange={(ruts) => setFiltros({ ...filtros, ruts })}
      />
      <CamposIngreso
        valor={{ desde: filtros.ingresoDesde ?? "", hasta: filtros.ingresoHasta ?? "" }}
        onChange={(v) => setFiltros({ ...filtros, ingresoDesde: v.desde, ingresoHasta: v.hasta })}
      />
      {hayFiltros && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full"
          onClick={() =>
            setFiltros({ ...filtros, supervisores: [], areas: [], estados: [], ruts: [], ingresoDesde: "", ingresoHasta: "" })
          }
        >
          Quitar filtros
        </Button>
      )}
    </div>
  );
}

export function PantallaConsulta() {
  const { usuario } = useSesion();
  const esSupervisor = usuario?.rol === "supervisor";
  const hoy = hoyISO();
  const [filtros, setFiltros] = useState<Filtros>({
    supervisores: [],
    areas: [],
    estados: [],
    ruts: [],
    desde: `${hoy.slice(0, 7)}-01`,
    hasta: hoy,
    ingresoDesde: "",
    ingresoHasta: "",
  });
  const { filas, error, cargando } = usePeriodo(filtros.desde, filtros.hasta);
  const opciones = useMemo(() => opcionesFiltros(filas.map((f) => f.trabajador)), [filas]);
  const grupos = useMemo(() => armarConsulta(filas, filtros), [filas, filtros]);
  const totalFilas = grupos.reduce((s, g) => s + g.filas.length, 0);
  const totalMinutos = grupos.reduce((s, g) => s + g.minutos, 0);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);

  const panel = <PanelFiltros filtros={filtros} setFiltros={setFiltros} opciones={opciones} esSupervisor={esSupervisor} />;

  return (
    <div className="lg:grid lg:grid-cols-[16rem_1fr] lg:gap-6">
      {/* Panel lateral fijo (escritorio) */}
      <aside className="hidden lg:block">
        <div className="sticky top-6 rounded-xl border p-4">
          <p className="mb-3 text-sm font-semibold">Filtros</p>
          {panel}
        </div>
      </aside>

      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Sheet open={filtrosAbiertos} onOpenChange={setFiltrosAbiertos}>
            <SheetTrigger render={<Button variant="outline" className="lg:hidden" />}>
              <SlidersHorizontal /> Filtros
            </SheetTrigger>
            <SheetContent side="left" className="w-80 gap-4 p-4">
              <SheetTitle>Filtros</SheetTitle>
              {panel}
            </SheetContent>
          </Sheet>
          <p className="text-sm text-muted-foreground">
            {formatearFecha(filtros.desde)} al {formatearFecha(filtros.hasta)} · {totalFilas.toLocaleString("es-CL")} filas ·{" "}
            {grupos.length} trabajadores · {formatearHoras(totalMinutos) || "0:00"} h
          </p>
          {cargando && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Cargando" />}
          <div className="ml-auto">
            <BotonesExportar
              modoPdf="lista"
              deshabilitado={grupos.length === 0}
              armar={() =>
                tablaConsulta({
                  grupos,
                  filtros,
                  nombres: new Map(opciones.trabajadores.map((t) => [t.rut, t.nombre])),
                  generado: marcaGenerado(usuario?.nombre ?? ""),
                })
              }
            />
          </div>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>No se pudo cargar la consulta</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {!cargando && !error && grupos.length === 0 && (
          <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
            No hay filas con estos filtros.
          </p>
        )}

        {grupos.length > 0 && (
          <div className="max-h-[calc(100dvh-13rem)] overflow-auto rounded-lg border">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="[&>th]:sticky [&>th]:top-0 [&>th]:z-10 [&>th]:border-b [&>th]:bg-muted [&>th]:px-3 [&>th]:py-2 [&>th]:text-left [&>th]:font-medium [&>th]:whitespace-nowrap">
                  <th>Nombre</th>
                  <th>Fecha</th>
                  <th>Día</th>
                  <th>Estado</th>
                  <th>Justificación</th>
                  <th>Observación</th>
                  <th className="text-right!">Entrada</th>
                  <th className="text-right!">Salida</th>
                  <th className="text-right!">Horas</th>
                </tr>
              </thead>
              <tbody>
                {grupos.map((g) => (
                  <Fragment key={g.trabajador.rut}>
                    {g.filas.map((f) => (
                      <tr key={f.fecha} className="hover:bg-muted/50 [&>td]:border-b [&>td]:px-3 [&>td]:py-1.5">
                        <td className="max-w-56 truncate" title={f.nombre}>
                          {f.nombre}
                        </td>
                        <td className="tabular-nums whitespace-nowrap">{formatearFecha(f.fecha)}</td>
                        <td>{f.dia}</td>
                        <td>
                          <InsigniaEstado estado={f.estado} />
                        </td>
                        <td className="whitespace-nowrap">{f.justificacion}</td>
                        <td className="max-w-56 truncate text-muted-foreground" title={f.observacion}>
                          {f.observacion}
                        </td>
                        <td className="text-right tabular-nums">{hhmm(f.entrada)}</td>
                        <td className="text-right tabular-nums whitespace-nowrap">
                          {hhmm(f.salida)}
                          {f.salida && f.fechaSalida && f.fechaSalida > f.fecha ? " +1" : ""}
                        </td>
                        <td className="text-right tabular-nums">{formatearHoras(f.minutos)}</td>
                      </tr>
                    ))}
                    <tr className="bg-muted/40 font-medium [&>td]:border-b [&>td]:px-3 [&>td]:py-1.5">
                      <td colSpan={8} className="text-right text-xs text-muted-foreground">
                        Subtotal {g.trabajador.nombre}
                      </td>
                      <td className="text-right tabular-nums">{formatearHoras(g.minutos) || "0:00"}</td>
                    </tr>
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
