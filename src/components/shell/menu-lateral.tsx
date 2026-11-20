"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { puedeVer } from "@/lib/auth/permisos";
import type { Rol } from "@/lib/modelo/tipos";
import { cn } from "@/lib/utils";
import { MENU } from "./navegacion";

export function MenuLateral({ rol, onNavegar }: { rol: Rol; onNavegar?: () => void }) {
  const pathname = usePathname();
  const items = MENU.filter((m) => puedeVer(rol, m.seccion));

  return (
    <nav aria-label="Menú principal" className="flex flex-col gap-0.5">
      {items.map(({ href, titulo, icono: Icono }) => {
        const activo = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavegar}
            aria-current={activo ? "page" : undefined}
            className={cn(
              "flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-sidebar-foreground/75 transition-colors",
              "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              "focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
              activo && "bg-sidebar-accent text-sidebar-accent-foreground",
            )}
          >
            <Icono
              className={cn("size-4 shrink-0", activo && "text-sidebar-primary")}
              aria-hidden
            />
            {titulo}
          </Link>
        );
      })}
    </nav>
  );
}
