"use client";

import { useEffect, useState } from "react";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { CloudDownload, Pencil, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSesion } from "@/lib/auth/sesion";
import { db } from "@/lib/firebase/cliente";
import { enlaceCtrlit, enlaceNominaCtrlit, rangoSugerido } from "@/lib/importacion/ctrlit";
import { COL } from "@/lib/modelo/colecciones";
import { formatearFecha, hoyISO } from "@/lib/modelo/fechas";
import type { FechaISO } from "@/lib/modelo/tipos";

/** Último día con marcaciones guardadas (null si no hay ninguna). */
async function ultimaFechaImportada(): Promise<FechaISO | null> {
  const snap = await getDocs(query(collection(db(), COL.marcaciones), orderBy("fecha", "desc"), limit(1)));
  return snap.empty ? null : (snap.docs[0].data().fecha as FechaISO);
}

/**
 * Abre la descarga del reporte de ctrlit con las fechas desde la última importación hasta hoy.
 * El archivo se descarga con la sesión de ctrlit del navegador; después se arrastra a Importar.
 */
export function BotonCtrlit() {
  const { modoDemo } = useSesion();
  const hoy = hoyISO();
  const [ultima, setUltima] = useState<FechaISO | null | undefined>(undefined);
  const [rango, setRango] = useState<{ desde: FechaISO; hasta: FechaISO } | null>(null);
  const [editando, setEditando] = useState(false);

  useEffect(() => {
    if (modoDemo) return;
    let vigente = true;
    ultimaFechaImportada()
      .then((f) => {
        if (!vigente) return;
        setUltima(f);
        setRango(rangoSugerido(f, hoy));
      })
      .catch(() => vigente && setRango(rangoSugerido(null, hoy)));
    return () => {
      vigente = false;
    };
  }, [modoDemo, hoy]);

  if (!rango) return null;

  return (
    <div className="rounded-xl border bg-muted/30 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">Descargar desde ctrlit</p>
          <p className="text-sm text-muted-foreground">
            {formatearFecha(rango.desde)} al {formatearFecha(rango.hasta)} · todas las áreas
            {ultima && !editando && rango.desde === ultima && " (desde el último día importado)"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditando(!editando)}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <Pencil className="size-3.5" aria-hidden /> Cambiar fechas
        </button>
        <a
          href={enlaceCtrlit(rango.desde, rango.hasta)}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants()}
        >
          <CloudDownload aria-hidden /> Descargar de ctrlit
        </a>
      </div>

      {editando && (
        <div className="mt-3 grid max-w-sm grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="block text-xs text-muted-foreground">Desde</span>
            <Input
              type="date"
              max={rango.hasta}
              value={rango.desde}
              onChange={(e) => e.target.value && setRango({ ...rango, desde: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-muted-foreground">Hasta</span>
            <Input
              type="date"
              min={rango.desde}
              max={hoy}
              value={rango.hasta}
              onChange={(e) => e.target.value && setRango({ ...rango, hasta: e.target.value })}
            />
          </label>
        </div>
      )}

      <ol className="mt-3 list-decimal space-y-0.5 pl-5 text-xs text-muted-foreground">
        <li>Pulsa “Descargar de ctrlit”. Si te pide iniciar sesión en ctrlit, entra y vuelve a pulsar el botón.</li>
        <li>Cuando termine la descarga, arrastra el archivo “Asistencia_….xls” al recuadro de abajo.</li>
      </ol>
    </div>
  );
}

/** Descarga la nómina de trabajadores de ctrlit (fecha de ingreso, supervisor, datos personales). */
export function BotonNominaCtrlit() {
  return (
    <div className="rounded-xl border bg-muted/30 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">Actualizar trabajadores desde ctrlit</p>
          <p className="text-sm text-muted-foreground">
            Fecha de ingreso, especialidad, tipo de costo, supervisor y datos personales.
          </p>
        </div>
        <a href={enlaceNominaCtrlit()} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
          <Users aria-hidden /> Descargar trabajadores
        </a>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Cuando termine la descarga, arrastra el archivo al mismo recuadro de abajo: se reconoce solo.
      </p>
    </div>
  );
}
