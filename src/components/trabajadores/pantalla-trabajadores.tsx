"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Loader2, Search } from "lucide-react";
import { FiltroIngreso, type RangoIngreso } from "@/components/comunes/filtro-ingreso";
import { SelectorMultiple } from "@/components/comunes/selector-multiple";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSesion } from "@/lib/auth/sesion";
import { pasaIngreso } from "@/lib/consulta/filtros";
import { usePeriodo } from "@/lib/datos/use-periodo";
import { EXPLICACION_PORCENTAJE, porcentajeAsistencia } from "@/lib/estados/porcentaje";
import { formatearFecha, hoyISO } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import { cn } from "@/lib/utils";
import { HorariosTrabajadores } from "./horarios";
import { TarifasTrabajadores } from "./tarifas";

type FiltroActivo = "activos" | "inactivos" | "todos";
type Orden = "nombre" | "ingreso-reciente" | "ingreso-antiguo";
const ORDENES: { valor: Orden; etiqueta: string }[] = [
  { valor: "nombre", etiqueta: "Nombre" },
  { valor: "ingreso-reciente", etiqueta: "Ingreso más reciente" },
  { valor: "ingreso-antiguo", etiqueta: "Ingreso más antiguo" },
];

export function colorPorcentaje(p: number | null) {
  if (p === null) return "text-muted-foreground";
  if (p >= 95) return "text-emerald-700";
  if (p >= 85) return "text-amber-700";
  return "text-red-700";
}

/** El administrador también edita aquí los horarios y las tarifas; el resto solo ve el listado. */
export function PantallaTrabajadores() {
  const { usuario } = useSesion();
  if (!usuario) return null;
  if (usuario.rol !== "admin") return <Listado />;
  return (
    <Tabs defaultValue="listado">
      <TabsList>
        <TabsTrigger value="listado">Listado</TabsTrigger>
        <TabsTrigger value="horarios">Horarios</TabsTrigger>
        <TabsTrigger value="tarifas">Tarifas</TabsTrigger>
      </TabsList>
      <TabsContent value="listado" className="pt-3">
        <Listado />
      </TabsContent>
      <TabsContent value="horarios" className="pt-3">
        <HorariosTrabajadores />
      </TabsContent>
      <TabsContent value="tarifas" className="pt-3">
        <TarifasTrabajadores />
      </TabsContent>
    </Tabs>
  );
}

function Listado() {
  const { usuario } = useSesion();
  const hoy = hoyISO();
  const desde = `${hoy.slice(0, 7)}-01`;
  const { filas, datos, error, cargando } = usePeriodo(desde, hoy);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<FiltroActivo>("activos");
  const [orden, setOrden] = useState<Orden>("nombre");
  const [ingreso, setIngreso] = useState<RangoIngreso>({ desde: "", hasta: "" });
  const [supervisores, setSupervisores] = useState<string[]>([]);

  const porRut = useMemo(() => new Map(filas.map((f) => [f.trabajador.rut, f])), [filas]);
  const opcionesSupervisor = useMemo(
    () =>
      [...new Set((datos?.trabajadores ?? []).map((t) => t.supervisor).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "es"))
        .map((s) => ({ valor: s, etiqueta: s })),
    [datos],
  );
  const lista = useMemo(() => {
    const q = busqueda.trim().toUpperCase();
    return (datos?.trabajadores ?? [])
      .filter((t) => (filtro === "todos" ? true : filtro === "activos" ? t.activo : !t.activo))
      .filter((t) => !q || t.nombre.includes(q) || t.rut.includes(q) || t.supervisor.includes(q))
      .filter((t) => pasaIngreso(t.fechaIngreso, ingreso.desde, ingreso.hasta))
      .filter((t) => supervisores.length === 0 || supervisores.includes(t.supervisor))
      .sort((a, b) => {
        const porNombre = a.nombre.localeCompare(b.nombre, "es");
        if (orden === "ingreso-reciente") return b.fechaIngreso.localeCompare(a.fechaIngreso) || porNombre;
        if (orden === "ingreso-antiguo") return a.fechaIngreso.localeCompare(b.fechaIngreso) || porNombre;
        return porNombre;
      });
  }, [datos, busqueda, filtro, orden, ingreso, supervisores]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Buscar trabajador"
            placeholder="Buscar por nombre, RUT o supervisor"
            className="pl-8"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        <div className="inline-flex rounded-lg border p-0.5" role="group" aria-label="Filtrar por estado">
          {(["activos", "inactivos", "todos"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFiltro(f)}
              aria-pressed={filtro === f}
              className={cn(
                "rounded-md px-3 py-1 text-sm capitalize",
                filtro === f ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {f}
            </button>
          ))}
        </div>
        {usuario?.rol !== "supervisor" && (
          <SelectorMultiple
            etiqueta="Supervisor"
            ocultarEtiqueta
            className="w-full sm:w-56"
            opciones={opcionesSupervisor}
            seleccion={supervisores}
            onChange={setSupervisores}
          />
        )}
        <FiltroIngreso valor={ingreso} onChange={setIngreso} />
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Ordenar por
          <select
            value={orden}
            onChange={(e) => setOrden(e.target.value as Orden)}
            className="h-9 rounded-lg border border-input bg-background px-2 text-sm text-foreground shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {ORDENES.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.etiqueta}
              </option>
            ))}
          </select>
        </label>
        {cargando && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Cargando" />}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar los trabajadores</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {datos && (
        <>
          <p className="text-xs text-muted-foreground">
            {lista.length} trabajadores · % de asistencia del mes en curso ({formatearFecha(desde)} al {formatearFecha(hoy)}).{" "}
            {EXPLICACION_PORCENTAJE}
          </p>
          <ul className="divide-y rounded-xl border">
            {lista.map((t) => {
              const p = porRut.get(t.rut) ? porcentajeAsistencia(porRut.get(t.rut)!.totales) : null;
              return (
                <li key={t.rut}>
                  <Link
                    href={`/trabajadores/${encodeURIComponent(t.rut)}`}
                    className="flex items-center gap-3 p-3 transition-colors hover:bg-muted/50 focus-visible:bg-muted focus-visible:outline-none"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {t.nombre}
                        {!t.activo && <span className="ml-2 rounded bg-zinc-200 px-1.5 py-0.5 text-xs font-normal">Inactivo</span>}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatearRut(t.rut)} · {t.area || "Sin área"} · {t.supervisor} · Ingreso {formatearFecha(t.fechaIngreso)}
                      </p>
                    </div>
                    <span className={cn("text-sm font-semibold tabular-nums", colorPorcentaje(p))}>
                      {p === null ? "—" : `${p.toLocaleString("es-CL")}%`}
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
