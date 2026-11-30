"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Info, Loader2, RotateCcw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useSesion } from "@/lib/auth/sesion";
import { cargarFeriados } from "@/lib/datos/catalogos";
import { mensajeErrorCarga } from "@/lib/datos/periodo";
import { formatearHoras } from "@/lib/estados/estados";
import { claveDia, sugerirHE, type MarcaTurno, type SugerenciaHE, type TrabajadorHorario } from "@/lib/horas-extras/horario";
import { cargarHorarios, cargarMarcasTurno } from "@/lib/horas-extras/horarios-servicio";
import type { ConfigHorasExtras } from "@/lib/horas-extras/modelo";
import { cargarConfigHE, cargarHorasExtras, type HoraExtraListado } from "@/lib/horas-extras/servicio";
import { diaCorto, formatearFecha, hoyISO } from "@/lib/modelo/fechas";
import { cn } from "@/lib/utils";
import { FormularioHE, type PropuestaHE } from "./formulario-he";
import { horasTxt, limitesMes, moverMes, nombreMes } from "./registro-he";

interface Datos {
  clave: string;
  trabajadores: TrabajadorHorario[];
  marcas: MarcaTurno[];
  anotadas: HoraExtraListado[];
  feriados: Map<string, string>;
  config: ConfigHorasExtras;
}

const explicacion = (s: SugerenciaHE) =>
  `Marcó ${s.entrada}–${s.salida} (${formatearHoras(s.trabajados)} h) · ${
    s.turno ? `turno ${s.turno.entrada}–${s.turno.salida}` : s.motivo === "feriado" ? "feriado" : "día libre"
  }`;

const unicos = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();

/** Posibles horas extras en días sin nada anotado. Cada una se revisa y aprueba por separado. */
export function SugerenciasHE() {
  const { usuario } = useSesion();
  const [mes, setMes] = useState(hoyISO().slice(0, 7));
  const { desde, hasta } = limitesMes(mes);
  const [version, setVersion] = useState(0);
  const clave = `${desde}|${version}`;
  const [cargado, setCargado] = useState<Datos | null>(null);
  const [error, setError] = useState<{ clave: string; mensaje: string } | null>(null);
  const [vista, setVista] = useState<"turno" | "libres">("turno");
  const [propuesta, setPropuesta] = useState<PropuestaHE | null>(null);

  useEffect(() => {
    if (!usuario) return;
    let vigente = true;
    Promise.all([
      cargarHorarios(usuario),
      cargarMarcasTurno(usuario, desde, hasta),
      cargarHorasExtras(usuario, desde, hasta),
      cargarFeriados(),
      cargarConfigHE(),
    ])
      .then(([trabajadores, marcas, anotadas, feriados, config]) => {
        if (vigente)
          setCargado({ clave, trabajadores, marcas, anotadas, config, feriados: new Map(feriados.map((f) => [f.fecha, f.descripcion])) });
      })
      .catch((e) => {
        console.error(e);
        if (vigente) setError({ clave, mensaje: mensajeErrorCarga(e) });
      });
    return () => {
      vigente = false;
    };
  }, [usuario, desde, hasta, clave]);

  const datos = cargado?.clave === clave ? cargado : null;
  const mensajeError = error?.clave === clave ? error.mensaje : null;
  const sugerencias = useMemo(() => (datos ? sugerirHE(datos) : []), [datos]);
  if (!usuario) return null;

  const sobreTurno = sugerencias.filter((s) => s.motivo === "turno");
  const libres = sugerencias.filter((s) => s.motivo !== "turno");
  const visibles = vista === "turno" ? sobreTurno : libres;
  const sinHorario = datos?.trabajadores.filter((t) => t.activo && !t.horario).length ?? 0;
  const totalHoras = (xs: SugerenciaHE[]) => horasTxt(xs.reduce((a, s) => a + s.horas, 0));

  function revisar(s: SugerenciaHE) {
    const t = datos?.trabajadores.find((x) => x.rut === s.rut);
    if (t) setPropuesta({ trabajador: t, fecha: s.fecha, horas: s.horas, detalle: explicacion(s) });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" aria-label="Mes anterior" onClick={() => setMes(moverMes(mes, -1))}>
          <ChevronLeft />
        </Button>
        <span className="min-w-36 text-center font-medium capitalize">{nombreMes(mes)}</span>
        <Button variant="outline" size="icon" aria-label="Mes siguiente" onClick={() => setMes(moverMes(mes, 1))}>
          <ChevronRight />
        </Button>
        <Button variant="outline" className="ml-auto" onClick={() => setVersion((v) => v + 1)}>
          <RotateCcw aria-hidden /> Actualizar
        </Button>
      </div>

      <Alert>
        <Info aria-hidden />
        <AlertTitle>Lo anotado manda</AlertTitle>
        <AlertDescription>
          Las horas de la plantilla o registradas a mano valen aunque no haya marcación. Aquí solo aparecen días sin nada anotado, y ninguna
          sugerencia se suma hasta que la apruebes. Si después se anota ese día, lo anotado la reemplaza.
        </AlertDescription>
      </Alert>

      {mensajeError && (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar las sugerencias</AlertTitle>
          <AlertDescription>{mensajeError}</AlertDescription>
        </Alert>
      )}
      {!datos && !mensajeError && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />}

      {datos && (
        <>
          {sinHorario > 0 && (
            <p className="text-sm text-amber-700">
              {sinHorario === 1 ? "1 trabajador no tiene" : `${sinHorario} trabajadores no tienen`} horario, por lo que no se calculan sus sugerencias.{" "}
              {usuario.rol === "admin" ? (
                <>
                  Puedes agregarlo en{" "}
                  <Link href="/trabajadores" className="font-medium underline underline-offset-2">
                    Trabajadores
                  </Link>
                  , pestaña Horarios.
                </>
              ) : (
                "Pídele al administrador que lo agregue."
              )}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2 sm:max-w-xl">
            {(
              [
                ["turno", "Sobre el turno", sobreTurno],
                ["libres", "Días libres y feriados", libres],
              ] as const
            ).map(([id, titulo, xs]) => (
              <button
                key={id}
                type="button"
                aria-pressed={vista === id}
                onClick={() => setVista(id)}
                className={cn("rounded-xl border p-3 text-left hover:bg-muted/50", vista === id && "border-primary bg-primary/5")}
              >
                <span className="block text-2xl font-semibold tabular-nums">{xs.length}</span>
                <span className="text-xs text-muted-foreground">
                  {titulo} · {totalHoras(xs)} h
                </span>
              </button>
            ))}
          </div>

          {vista === "libres" && libres.length > 0 && (
            <Alert>
              <AlertTriangle aria-hidden />
              <AlertTitle>Revisa con cuidado</AlertTitle>
              <AlertDescription>
                En estos días se sugiere todo el tiempo entre la entrada y la salida, sin descontar la colación. Aprueba solo lo que de verdad se
                paga como hora extra.
              </AlertDescription>
            </Alert>
          )}

          {visibles.length === 0 ? (
            <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-12 text-center">
              <CheckCircle2 className="size-8 text-muted-foreground" aria-hidden />
              <p className="mt-3 font-medium">No hay sugerencias en esta lista</p>
            </div>
          ) : (
            <ul className="divide-y rounded-xl border">
              {visibles.map((s) => (
                <li key={claveDia(s)} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3 sm:flex-nowrap">
                  <div className="w-20 shrink-0 text-sm tabular-nums">
                    <span className="text-muted-foreground">{diaCorto(s.fecha)}</span> {formatearFecha(s.fecha).slice(0, 5)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{s.nombre}</p>
                    <p className="text-xs text-muted-foreground">{explicacion(s)}</p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums">
                    {horasTxt(s.horas)} h · {s.recargo}%
                  </span>
                  <Button size="sm" variant="outline" aria-label={`Revisar sugerencia de ${s.nombre} del ${formatearFecha(s.fecha)}`} onClick={() => revisar(s)}>
                    Revisar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {propuesta && datos && (
        <FormularioHE
          key={claveDia({ rut: propuesta.trabajador.rut, fecha: propuesta.fecha })}
          usuario={usuario}
          trabajadores={datos.trabajadores}
          feriados={datos.feriados}
          config={datos.config}
          sugerencias={{
            faenas: unicos(datos.anotadas.map((h) => h.faena)),
            cultivos: unicos(datos.anotadas.map((h) => h.cultivo)),
            cargos: unicos(datos.anotadas.map((h) => h.cargo)),
          }}
          editando={null}
          propuesta={propuesta}
          onCerrar={() => setPropuesta(null)}
          onGuardado={() => {
            setPropuesta(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}
