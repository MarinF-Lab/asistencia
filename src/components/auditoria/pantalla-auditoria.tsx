"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  type QueryDocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";
import { Loader2, Search } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mensajeErrorCarga } from "@/lib/datos/periodo";
import { db } from "@/lib/firebase/cliente";
import { COL } from "@/lib/modelo/colecciones";
import type { AccionAuditoria } from "@/lib/modelo/tipos";
import { cn } from "@/lib/utils";

const POR_PAGINA = 100;

const ACCION: Record<AccionAuditoria, { texto: string; clase: string }> = {
  importar: { texto: "Importación", clase: "bg-emerald-100 text-emerald-800" },
  "marcaciones.eliminar": { texto: "Eliminó marcaciones", clase: "bg-red-100 text-red-800" },
  "justificacion.crear": { texto: "Justificó", clase: "bg-violet-100 text-violet-800" },
  "justificacion.editar": { texto: "Editó justificación", clase: "bg-violet-100 text-violet-800" },
  "justificacion.eliminar": { texto: "Eliminó justificación", clase: "bg-red-100 text-red-800" },
  "trabajador.editar": { texto: "Editó trabajador", clase: "bg-sky-100 text-sky-800" },
  "feriado.editar": { texto: "Feriados", clase: "bg-zinc-100 text-zinc-700" },
  "tipoJustificacion.editar": { texto: "Tipos de justificación", clase: "bg-zinc-100 text-zinc-700" },
  "usuario.crear": { texto: "Creó usuario", clase: "bg-amber-100 text-amber-800" },
  "usuario.editar": { texto: "Editó usuario", clase: "bg-amber-100 text-amber-800" },
  exportar: { texto: "Exportó", clase: "bg-zinc-100 text-zinc-700" },
  "horasExtras.crear": { texto: "Registró horas extras", clase: "bg-teal-100 text-teal-800" },
  "horasExtras.editar": { texto: "Editó horas extras", clase: "bg-teal-100 text-teal-800" },
  "horasExtras.eliminar": { texto: "Eliminó horas extras", clase: "bg-red-100 text-red-800" },
  "tarifas.editar": { texto: "Tarifas", clase: "bg-zinc-100 text-zinc-700" },
  "configuracion.editar": { texto: "Configuración", clase: "bg-zinc-100 text-zinc-700" },
};

interface Registro {
  id: string;
  accion: AccionAuditoria;
  usuarioNombre: string;
  fecha: Date | null;
  detalle: string;
}

const formato = new Intl.DateTimeFormat("es-CL", {
  timeZone: "America/Santiago",
  dateStyle: "short",
  timeStyle: "short",
});

export function PantallaAuditoria() {
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [ultimo, setUltimo] = useState<QueryDocumentSnapshot | null>(null);
  const [hayMas, setHayMas] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [accion, setAccion] = useState<AccionAuditoria | "">("");

  async function cargar(desde: QueryDocumentSnapshot | null) {
    setCargando(true);
    try {
      const q = query(
        collection(db(), COL.auditoria),
        orderBy("fecha", "desc"),
        ...(desde ? [startAfter(desde)] : []),
        limit(POR_PAGINA),
      );
      const snap = await getDocs(q);
      const nuevos = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          accion: x.accion,
          usuarioNombre: x.usuarioNombre ?? "",
          fecha: (x.fecha as Timestamp | null)?.toDate?.() ?? null,
          detalle: x.detalle ?? "",
        };
      });
      setRegistros((r) => (desde ? [...r, ...nuevos] : nuevos));
      setUltimo(snap.docs[snap.docs.length - 1] ?? null);
      setHayMas(snap.docs.length === POR_PAGINA);
    } catch (e) {
      console.error(e);
      setError(mensajeErrorCarga(e));
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    // Carga inicial al montar la pantalla.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar(null);
  }, []);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return registros.filter(
      (r) =>
        (!accion || r.accion === accion) &&
        (!q || `${r.usuarioNombre} ${r.detalle}`.toLowerCase().includes(q)),
    );
  }, [registros, busqueda, accion]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Buscar en la auditoría"
            placeholder="Buscar por usuario o detalle"
            className="pl-8"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        <select
          aria-label="Filtrar por acción"
          value={accion}
          onChange={(e) => setAccion(e.target.value as AccionAuditoria | "")}
          className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <option value="">Todas las acciones</option>
          {Object.entries(ACCION).map(([k, v]) => (
            <option key={k} value={k}>
              {v.texto}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>No se pudo cargar la auditoría</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <ul className="divide-y rounded-xl border">
        {visibles.map((r) => {
          const a = ACCION[r.accion] ?? { texto: r.accion, clase: "bg-zinc-100 text-zinc-700" };
          return (
            <li key={r.id} className="space-y-1 p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={cn("rounded-md px-1.5 py-0.5 font-medium", a.clase)}>{a.texto}</span>
                <span className="font-medium">{r.usuarioNombre}</span>
                <span className="ml-auto text-muted-foreground tabular-nums">{r.fecha ? formato.format(r.fecha) : ""}</span>
              </div>
              <p className="text-sm">{r.detalle}</p>
            </li>
          );
        })}
        {!cargando && visibles.length === 0 && (
          <li className="p-6 text-center text-sm text-muted-foreground">Sin registros.</li>
        )}
      </ul>

      <div className="flex items-center justify-center gap-2">
        {cargando && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Cargando" />}
        {hayMas && !cargando && registros.length > 0 && (
          <Button variant="outline" onClick={() => cargar(ultimo)}>
            Cargar más
          </Button>
        )}
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Los registros de auditoría no se pueden editar ni borrar.
      </p>
    </div>
  );
}
