"use client";

import { useEffect, useMemo, useState } from "react";
import { useSesion } from "@/lib/auth/sesion";
import { calcularPeriodo, type FilaTrabajador } from "@/lib/estados/estados";
import { hoyISO } from "@/lib/modelo/fechas";
import type { FechaISO } from "@/lib/modelo/tipos";
import { cargarPeriodo, mensajeErrorCarga, type DatosPeriodo } from "./periodo";

/**
 * Carga los datos de un período y calcula los estados. `version` permite forzar una recarga
 * (por ejemplo, después de crear una justificación).
 */
export function usePeriodo(desde: FechaISO, hasta: FechaISO, version = 0) {
  const { usuario } = useSesion();
  const [estado, setEstado] = useState<{ clave: string; datos?: DatosPeriodo; error?: string } | null>(null);
  const clave = `${desde}|${hasta}|${version}`;
  const valido = desde && hasta && desde <= hasta;

  useEffect(() => {
    if (!usuario || !valido) return;
    let vigente = true;
    cargarPeriodo(usuario, desde, hasta)
      .then((datos) => vigente && setEstado({ clave, datos }))
      .catch((e) => {
        console.error(e);
        if (vigente) setEstado({ clave, error: mensajeErrorCarga(e) });
      });
    return () => {
      vigente = false;
    };
  }, [usuario, desde, hasta, clave, valido]);

  const hoy = hoyISO();
  const actual = estado?.clave === clave ? estado : null;
  const filas: FilaTrabajador[] = useMemo(
    () => (actual?.datos ? calcularPeriodo({ desde, hasta, hoy, ...actual.datos }) : []),
    [actual, desde, hasta, hoy],
  );

  return {
    filas,
    datos: actual?.datos ?? null,
    error: actual?.error ?? null,
    cargando: !!valido && !actual,
    hoy,
  };
}
