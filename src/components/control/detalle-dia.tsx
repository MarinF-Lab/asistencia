"use client";

import Link from "next/link";
import { FileCheck2, IdCard } from "lucide-react";
import { InsigniaEstado } from "@/components/estados/estado-visual";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { puedeJustificar } from "@/lib/auth/permisos";
import type { DiaTrabajador, TrabajadorEstado } from "@/lib/estados/estados";
import { formatearHoras } from "@/lib/estados/estados";
import { diaSemana, formatearFecha } from "@/lib/modelo/fechas";
import { formatearRut } from "@/lib/modelo/rut";
import type { Rol } from "@/lib/modelo/tipos";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const hhmm = (h: string | null) => (h ? h.slice(0, 5) : "—");

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
      <dd className="text-base font-medium tabular-nums">{valor}</dd>
    </div>
  );
}

export function DetalleDia({
  seleccion,
  rol,
  onCerrar,
}: {
  seleccion: { trabajador: TrabajadorEstado; dia: DiaTrabajador } | null;
  rol: Rol;
  onCerrar: () => void;
}) {
  const d = seleccion?.dia;
  const t = seleccion?.trabajador;
  const justificable =
    d?.estado && ["Ausente", "Falta entrada", "Falta salida"].includes(d.estado) && puedeJustificar(rol);

  return (
    <Sheet open={!!seleccion} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-sm">
        {t && d && (
          <>
            <SheetHeader className="border-b">
              <SheetTitle>{t.nombre}</SheetTitle>
              <SheetDescription>
                {DIAS[diaSemana(d.fecha)]} {formatearFecha(d.fecha)} · {formatearRut(t.rut)}
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-5 overflow-y-auto p-4">
              <div className="flex flex-wrap items-center gap-2">
                {d.estado ? (
                  <InsigniaEstado estado={d.estado} />
                ) : (
                  <span className="text-sm text-muted-foreground">Sin estado (fuera del período laboral)</span>
                )}
                {d.estado === "Justificado" && d.estadoOriginal && (
                  <span className="text-xs text-muted-foreground">(era {d.estadoOriginal})</span>
                )}
                {d.feriado && <span className="text-xs text-muted-foreground">Feriado: {d.feriado}</span>}
              </div>

              <dl className="grid grid-cols-3 gap-3">
                <Dato etiqueta="Entrada" valor={hhmm(d.entrada)} />
                <Dato
                  etiqueta="Salida"
                  valor={hhmm(d.salida) + (d.fechaSalida && d.salida && d.fechaSalida > d.fecha ? " +1" : "")}
                />
                <Dato etiqueta="Horas" valor={formatearHoras(d.minutos) || "—"} />
              </dl>

              {d.marcas.length > 1 && (
                <div>
                  <p className="mb-1 text-xs text-muted-foreground">Marcas del día ({d.marcas.length})</p>
                  <ul className="space-y-0.5 text-sm tabular-nums">
                    {d.marcas.map((m, i) => (
                      <li key={m.id ?? i}>
                        {hhmm(m.horaEntrada)} – {hhmm(m.horaSalida)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {d.justificacion && (
                <div className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm">
                  <p className="font-medium text-violet-900">{d.justificacion.tipo}</p>
                  <p className="text-xs text-violet-800">
                    {d.justificacion.desde === d.justificacion.hasta
                      ? formatearFecha(d.justificacion.desde)
                      : `${formatearFecha(d.justificacion.desde)} al ${formatearFecha(d.justificacion.hasta)}`}
                  </p>
                  {d.justificacion.observacion && <p className="mt-1 text-violet-900">{d.justificacion.observacion}</p>}
                </div>
              )}

              {justificable && (
                <Link
                  href={`/justificaciones?rut=${encodeURIComponent(t.rut)}&fecha=${d.fecha}`}
                  className={buttonVariants({ className: "w-full" })}
                >
                  <FileCheck2 aria-hidden /> Justificar
                </Link>
              )}
              <Link
                href={`/trabajadores/${encodeURIComponent(t.rut)}`}
                className={buttonVariants({ variant: "outline", className: "w-full" })}
              >
                <IdCard aria-hidden /> Ver ficha del trabajador
              </Link>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
