/**
 * Tablas de los reportes de horas extras. La pantalla, el Excel y el PDF usan estas mismas filas.
 * Si `tarifas` es null (supervisores), no hay ficha, valores ni montos en ninguna columna.
 */
import {
  resumirPorDia,
  resumirPorTrabajador,
  totalizar,
  type RegistroReporte,
  type ResumenTrabajador,
  type Tarifas,
} from "@/lib/horas-extras/reportes";
import { diaCorto, formatearFecha } from "@/lib/modelo/fechas";
import type { FechaISO } from "@/lib/modelo/tipos";
import type { Celda, TablaExportable } from "./tablas";

export interface DatosReporteHE {
  registros: RegistroReporte[];
  tarifas: Tarifas;
  desde: FechaISO;
  hasta: FechaISO;
  busqueda: string;
  generado: string;
}

/** La ficha va como número (igual que en la planilla) si es posible. */
const celdaFicha = (r: ResumenTrabajador): Celda => {
  const f = r.tarifa?.ficha.trim() ?? "";
  return /^[1-9]\d*$/.test(f) ? Number(f) : f || null;
};

const subtitulo = (p: DatosReporteHE, extra: string[] = []) => [
  `Período: ${formatearFecha(p.desde)} al ${formatearFecha(p.hasta)}`,
  p.busqueda.trim() ? `Búsqueda: "${p.busqueda.trim()}"` : "Todos los trabajadores visibles",
  ...extra,
  `Generado: ${p.generado}`,
];

/** Como la hoja RESUMEN: ficha, nombre, valores, horas y total en pesos. */
export function tablaHEPorTrabajador(p: DatosReporteHE): TablaExportable {
  const resumen = resumirPorTrabajador(p.registros, p.tarifas);
  const t = totalizar(resumen);
  const conPesos = p.tarifas !== null;
  const sinTarifa = conPesos ? resumen.filter((r) => !r.tarifa).length : 0;
  const horas = (r: { horas50: number; horas100: number }): Celda[] => [r.horas50, r.horas100, r.horas50 + r.horas100];

  const filas = resumen.map((r): Celda[] =>
    conPesos
      ? [
          celdaFicha(r),
          r.nombre,
          r.tarifa && { pesos: r.tarifa.valor50 },
          r.tarifa && { pesos: r.tarifa.valor100 },
          ...horas(r),
          r.monto === null ? "Sin tarifa" : { pesos: r.monto },
        ]
      : [r.nombre, ...horas(r)],
  );
  filas.push(conPesos ? [null, "Total general", null, null, ...horas(t), { pesos: t.monto }] : ["Total general", ...horas(t)]);

  const encabezado = [
    ...(conPesos ? ["Ficha", "Trabajador", "Valor 50%", "Valor 100%"] : ["Trabajador"]),
    "Horas 50%",
    "Horas 100%",
    "Total horas",
    ...(conPesos ? ["Total $"] : []),
  ];
  const nombre = encabezado.indexOf("Trabajador");
  return {
    titulo: "Horas extras por trabajador",
    subtitulo: subtitulo(
      p,
      sinTarifa ? [`${sinTarifa} ${sinTarifa === 1 ? "trabajador" : "trabajadores"} sin tarifa: no se incluyen en el total en pesos`] : [],
    ),
    encabezado,
    filas,
    subtotales: [filas.length - 1],
    columnasFijas: nombre + 1,
    numericas: encabezado.map((_, i) => i).filter((i) => i > nombre),
    anchosPdf: { [nombre]: 95 },
    nombreHoja: "Por trabajador",
    nombreArchivo: `horas-extras_por-trabajador_${p.desde}_${p.hasta}`,
  };
}

/** Como la hoja POR DIA: horas de cada trabajador por día. No incluye montos para nadie. */
export function tablaHEPorDia(p: DatosReporteHE): TablaExportable {
  const { fechas, porFecha, porPersona } = resumirPorDia(p.registros);
  const resumen = resumirPorTrabajador(p.registros, p.tarifas);
  const t = totalizar(resumen);
  const conFicha = p.tarifas !== null;
  const fijas = conFicha ? ["Ficha", "Trabajador"] : ["Trabajador"];
  const vacias = conFicha ? [null] : [];

  const filas = resumen.map((r): Celda[] => {
    const dias = porPersona.get(r.rut)!;
    return [
      ...(conFicha ? [celdaFicha(r)] : []),
      r.nombre,
      ...fechas.map((f) => {
        const d = dias.get(f);
        return d ? d.horas50 + d.horas100 : null;
      }),
      r.horas50,
      r.horas100,
      r.horas50 + r.horas100,
    ];
  });
  const n = filas.length;
  filas.push(
    [...vacias, "Total al 50%", ...fechas.map((f) => porFecha.get(f)!.horas50 || null), t.horas50, null, t.horas50],
    [...vacias, "Total al 100%", ...fechas.map((f) => porFecha.get(f)!.horas100 || null), null, t.horas100, t.horas100],
    [
      ...vacias,
      "Total general",
      ...fechas.map((f) => porFecha.get(f)!.horas50 + porFecha.get(f)!.horas100),
      t.horas50,
      t.horas100,
      t.horas50 + t.horas100,
    ],
  );

  const encabezado = [...fijas, ...fechas.map((f) => formatearFecha(f).slice(0, 5)), "50%", "100%", "Total"];
  return {
    titulo: "Horas extras por día",
    subtitulo: subtitulo(p),
    encabezado,
    encabezado2: [...fijas.map(() => ""), ...fechas.map(diaCorto), "", "", ""],
    filas,
    subtotales: [n, n + 1, n + 2],
    columnasFijas: fijas.length,
    numericas: encabezado.map((_, i) => i).filter((i) => i >= fijas.length),
    nombreHoja: "Por día",
    nombreArchivo: `horas-extras_por-dia_${p.desde}_${p.hasta}`,
  };
}
