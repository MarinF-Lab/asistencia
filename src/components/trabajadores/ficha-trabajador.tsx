"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { doc, getDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { toast } from "sonner";
import { InsigniaEstado, VISUAL_ESTADO } from "@/components/estados/estado-visual";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSesion } from "@/lib/auth/sesion";
import { auditarEnLote } from "@/lib/datos/catalogos";
import { mensajeErrorCarga } from "@/lib/datos/periodo";
import { usePeriodo } from "@/lib/datos/use-periodo";
import { ESTADOS_TOTALES, formatearHoras } from "@/lib/estados/estados";
import { EXPLICACION_PORCENTAJE, porcentajeAsistencia } from "@/lib/estados/porcentaje";
import { db } from "@/lib/firebase/cliente";
import { COL } from "@/lib/modelo/colecciones";
import { diaCorto, formatearFecha, hoyISO, sumarDias } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import type { Trabajador } from "@/lib/modelo/tipos";
import { cn } from "@/lib/utils";
import { HorarioYTarifa } from "./horario-y-tarifa";
import { colorPorcentaje } from "./pantalla-trabajadores";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const hhmm = (h: string | null) => (h ? h.slice(0, 5) : "—");

function limites(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  const sig = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
  return { desde: `${mes}-01`, hasta: sumarDias(sig, -1) };
}
function mover(mes: string, d: number) {
  const [a, m] = mes.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1 + d, 1));
  return `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, "0")}`;
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
      <dd className="text-sm font-medium">{valor || "—"}</dd>
    </div>
  );
}

export function FichaTrabajador() {
  const { rut: rutParam } = useParams<{ rut: string }>();
  const rut = decodeURIComponent(rutParam);
  const { usuario } = useSesion();
  const [t, setT] = useState<(Trabajador & { rut: string }) | null>(null);
  const [errorFicha, setErrorFicha] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [mes, setMes] = useState(hoyISO().slice(0, 7));
  const { desde, hasta } = limites(mes);
  const { filas, error, cargando } = usePeriodo(desde, hasta, version);
  const fila = useMemo(() => filas.find((f) => f.trabajador.rut === rut), [filas, rut]);

  useEffect(() => {
    let vigente = true;
    getDoc(doc(db(), COL.trabajadores, rut))
      .then((s) => {
        if (!vigente) return;
        if (!s.exists()) setErrorFicha("No existe un trabajador con ese RUT.");
        else setT({ ...(s.data() as Trabajador), rut });
      })
      .catch((e) => vigente && setErrorFicha(mensajeErrorCarga(e)));
    return () => {
      vigente = false;
    };
  }, [rut, version]);

  if (errorFicha)
    return (
      <Alert variant="destructive">
        <AlertTitle>No se pudo abrir la ficha</AlertTitle>
        <AlertDescription>{errorFicha}</AlertDescription>
      </Alert>
    );
  if (!t || !usuario) return <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />;

  const p = fila ? porcentajeAsistencia(fila.totales) : null;
  const [anio, numMes] = mes.split("-").map(Number);

  return (
    <div className="space-y-6">
      <Link href="/trabajadores" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Trabajadores
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t.nombre}</h1>
          <p className="text-sm text-muted-foreground">
            {formatearRut(rut)} {!t.activo && "· Inactivo"}
          </p>
        </div>
        <div className="text-right">
          <p className={cn("text-3xl font-semibold tabular-nums", colorPorcentaje(p))}>
            {p === null ? "—" : `${p.toLocaleString("es-CL")}%`}
          </p>
          <p className="text-xs text-muted-foreground" title={EXPLICACION_PORCENTAJE}>
            asistencia en {MESES[numMes - 1]}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-4 rounded-xl border p-4 sm:grid-cols-4">
        <Dato etiqueta="Código" valor={t.codigo} />
        <Dato etiqueta="Especialidad" valor={t.especialidad} />
        <Dato etiqueta="Área" valor={t.area} />
        <Dato etiqueta="Supervisor" valor={t.supervisor} />
        <Dato etiqueta="Contrato" valor={t.contrato} />
        <Dato etiqueta="Último turno marcado" valor={t.turno ?? ""} />
        <Dato etiqueta="Fecha de ingreso" valor={formatearFecha(t.fechaIngreso)} />
        <Dato etiqueta="Última marcación" valor={formatearFecha(t.ultimaMarcacion)} />
        <Dato etiqueta="Tipo de costo" valor={t.tipoCosto ?? ""} />
      </dl>

      {/* Datos personales de la nómina de ctrlit: solo el administrador los ve en pantalla. */}
      {usuario.rol === "admin" && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Datos personales</h2>
          <dl className="grid grid-cols-2 gap-4 rounded-xl border p-4 sm:grid-cols-4">
            <Dato etiqueta="Email de contacto" valor={t.email ?? ""} />
            <Dato etiqueta="Estado civil" valor={t.estadoCivil ?? ""} />
            <Dato etiqueta="Sexo" valor={t.sexo ?? ""} />
            <Dato etiqueta="Fecha de nacimiento" valor={t.fechaNacimiento ? formatearFecha(t.fechaNacimiento) : ""} />
            <Dato etiqueta="Domicilio" valor={t.domicilio ?? ""} />
            <Dato etiqueta="Comuna" valor={t.comuna ?? ""} />
          </dl>
          {!t.email && !t.domicilio && !t.comuna && (
            <p className="text-xs text-muted-foreground">
              Sin datos aún: se completan al importar la nómina de trabajadores de ctrlit.
            </p>
          )}
        </section>
      )}

      <HorarioYTarifa key={rut} t={t} onGuardado={() => setVersion((v) => v + 1)} />

      {usuario.rol === "admin" && <EditarEstado t={t} onGuardado={() => setVersion((v) => v + 1)} />}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold">Historial</h2>
          <Button variant="outline" size="icon" aria-label="Mes anterior" onClick={() => setMes(mover(mes, -1))}>
            <ChevronLeft />
          </Button>
          <span className="min-w-32 text-center text-sm font-medium capitalize">
            {MESES[numMes - 1]} {anio}
          </span>
          <Button variant="outline" size="icon" aria-label="Mes siguiente" onClick={() => setMes(mover(mes, 1))}>
            <ChevronRight />
          </Button>
          {cargando && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Cargando" />}
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {fila && (
          <>
            <div className="flex flex-wrap gap-2">
              {ESTADOS_TOTALES.map((e) => (
                <span key={e} className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm">
                  <span className={cn("size-2.5 rounded-full", VISUAL_ESTADO[e].punto)} aria-hidden />
                  {e}: <strong className="tabular-nums">{fila.totales[e]}</strong>
                </span>
              ))}
              <span className="rounded-lg border px-2.5 py-1 text-sm">
                Horas: <strong className="tabular-nums">{formatearHoras(fila.minutosTotales) || "0:00"}</strong>
              </span>
            </div>
            <ul className="divide-y rounded-xl border text-sm">
              {fila.dias
                .filter((d) => d.estado)
                .map((d) => (
                  <li key={d.fecha} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                    <span className="w-24 tabular-nums">
                      <span className="text-muted-foreground">{diaCorto(d.fecha)}</span> {formatearFecha(d.fecha).slice(0, 5)}
                    </span>
                    <InsigniaEstado estado={d.estado!} />
                    <span className="tabular-nums text-muted-foreground">
                      {d.entrada || d.salida ? `${hhmm(d.entrada)} – ${hhmm(d.salida)}` : ""}
                    </span>
                    {d.minutos !== null && <span className="tabular-nums">{formatearHoras(d.minutos)} h</span>}
                    {d.justificacion && (
                      <span className="text-xs text-violet-800">
                        {d.justificacion.tipo}
                        {d.justificacion.observacion && `: ${d.justificacion.observacion}`}
                      </span>
                    )}
                  </li>
                ))}
            </ul>
          </>
        )}
        {!cargando && !fila && !error && (
          <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            Sin datos en este mes.
          </p>
        )}
      </section>
    </div>
  );
}

/** Solo administrador: activar/desactivar (con fecha de baja) y corregir la fecha de ingreso. */
function EditarEstado({ t, onGuardado }: { t: Trabajador & { rut: string }; onGuardado: () => void }) {
  const { usuario } = useSesion();
  const [activo, setActivo] = useState(t.activo);
  const [fechaBaja, setFechaBaja] = useState(t.fechaBaja ?? hoyISO());
  const [fechaIngreso, setFechaIngreso] = useState(t.fechaIngreso);
  const [guardando, setGuardando] = useState(false);
  const cambios = activo !== t.activo || fechaIngreso !== t.fechaIngreso || (!activo && fechaBaja !== t.fechaBaja);

  async function guardar() {
    if (!usuario) return;
    setGuardando(true);
    try {
      const lote = writeBatch(db());
      const baja = activo ? null : fechaBaja;
      lote.update(doc(db(), COL.trabajadores, t.rut), {
        activo,
        fechaBaja: baja,
        fechaIngreso,
        // Una corrección manual no se pisa con la primera marcación de una importación.
        ...(fechaIngreso !== t.fechaIngreso ? { fechaIngresoOficial: true } : {}),
        actualizadoEn: serverTimestamp(),
      });
      auditarEnLote(
        lote,
        usuario,
        "trabajador.editar",
        `Editó a ${t.nombre}: ${activo ? "activo" : `inactivo desde ${formatearFecha(baja)}`}, ingreso ${formatearFecha(fechaIngreso)}.`,
        { rut: t.rut },
      );
      await lote.commit();
      toast.success("Trabajador actualizado");
      onGuardado();
    } catch (e) {
      console.error(e);
      toast.error("No se pudo guardar.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-muted/30 p-4">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
        Activo
      </label>
      {!activo && (
        <label className="space-y-1">
          <span className="block text-xs text-muted-foreground">Inactivo desde</span>
          <Input type="date" value={fechaBaja} onChange={(e) => setFechaBaja(e.target.value)} className="w-40" />
        </label>
      )}
      <label className="space-y-1">
        <span className="block text-xs text-muted-foreground">Fecha de ingreso</span>
        <Input type="date" value={fechaIngreso} onChange={(e) => setFechaIngreso(e.target.value)} className="w-40" />
      </label>
      <Button onClick={guardar} disabled={!cambios || guardando} className="ml-auto">
        {guardando && <Loader2 className="animate-spin" aria-hidden />} Guardar cambios
      </Button>
      <p className="w-full text-xs text-muted-foreground">
        Antes del ingreso y desde la fecha de baja no se marca “Ausente”.
      </p>
    </div>
  );
}
