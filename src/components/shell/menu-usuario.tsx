"use client";

import { ChevronsUpDown, LogOut } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NOMBRE_ROL } from "@/lib/auth/permisos";
import type { UsuarioSesion } from "@/lib/auth/sesion";

function iniciales(nombre: string): string {
  const partes = nombre.replace(/@.*/, "").split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function MenuUsuario({ usuario, onSalir }: { usuario: UsuarioSesion; onSalir: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
          {iniciales(usuario.nombre)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{usuario.nombre}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {NOMBRE_ROL[usuario.rol]}
          </span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <div className="px-2 py-1.5 text-xs text-muted-foreground">
          <p className="truncate">{usuario.email}</p>
          {usuario.supervisor && <p className="truncate">Equipo: {usuario.supervisor}</p>}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onSalir}>
          <LogOut aria-hidden />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
