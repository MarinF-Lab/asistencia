import {
  CalendarDays,
  Clock,
  FileCheck2,
  LayoutDashboard,
  ListFilter,
  ScrollText,
  Settings,
  Upload,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Seccion } from "@/lib/auth/permisos";

export interface ItemMenu {
  seccion: Seccion;
  href: string;
  titulo: string;
  icono: LucideIcon;
}

export const MENU: ItemMenu[] = [
  { seccion: "panel", href: "/panel", titulo: "Panel", icono: LayoutDashboard },
  { seccion: "control", href: "/control", titulo: "Control", icono: CalendarDays },
  { seccion: "consulta", href: "/consulta", titulo: "Consulta", icono: ListFilter },
  { seccion: "justificaciones", href: "/justificaciones", titulo: "Justificaciones", icono: FileCheck2 },
  { seccion: "trabajadores", href: "/trabajadores", titulo: "Trabajadores", icono: Users },
  { seccion: "horasExtras", href: "/horas-extras", titulo: "Horas extras", icono: Clock },
  { seccion: "importar", href: "/importar", titulo: "Importar", icono: Upload },
  { seccion: "configuracion", href: "/configuracion", titulo: "Configuración", icono: Settings },
  { seccion: "auditoria", href: "/auditoria", titulo: "Auditoría", icono: ScrollText },
];

/** Sección a la que pertenece una ruta ("/control/2026-11" → "control"). */
export function seccionDeRuta(pathname: string): Seccion | null {
  const item = MENU.find((m) => pathname === m.href || pathname.startsWith(m.href + "/"));
  return item?.seccion ?? null;
}
