"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Lock, Menu } from "lucide-react";
import { Marca } from "@/components/marca";
import { MenuLateral } from "@/components/shell/menu-lateral";
import { MenuUsuario } from "@/components/shell/menu-usuario";
import { MENU, seccionDeRuta } from "@/components/shell/navegacion";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { puedeVer } from "@/lib/auth/permisos";
import { useSesion } from "@/lib/auth/sesion";

export function ShellApp({ children }: { children: React.ReactNode }) {
  const { estado, usuario, modoDemo, salir } = useSesion();
  const router = useRouter();
  const pathname = usePathname();
  const [menuAbierto, setMenuAbierto] = useState(false);

  useEffect(() => {
    if (estado.tipo === "anonimo" || estado.tipo === "sinRol") router.replace("/ingresar");
  }, [estado, router]);

  if (!usuario) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-label="Cargando" />
      </div>
    );
  }

  const seccion = seccionDeRuta(pathname);
  const permitido = !seccion || puedeVer(usuario.rol, seccion);
  const titulo = MENU.find((m) => m.seccion === seccion)?.titulo ?? "";

  async function cerrarSesion() {
    await salir();
    router.replace("/ingresar");
  }

  const pieMenu = (
    <div className="space-y-2">
      {modoDemo && (
        <p className="rounded-md bg-amber-100 px-2 py-1.5 text-xs text-amber-900">
          Modo demostración: sin conexión a Firebase.
        </p>
      )}
      <MenuUsuario usuario={usuario} onSalir={cerrarSesion} />
    </div>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      {/* Menú lateral fijo (escritorio) */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r bg-sidebar p-3 text-sidebar-foreground lg:flex">
        <Marca className="px-2 pt-2" />
        <div className="flex-1 overflow-y-auto">
          <MenuLateral rol={usuario.rol} />
        </div>
        {pieMenu}
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Barra superior (celular / tablet) */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur lg:hidden">
          <Sheet open={menuAbierto} onOpenChange={setMenuAbierto}>
            <SheetTrigger
              render={<Button variant="ghost" size="icon" aria-label="Abrir menú" />}
            >
              <Menu />
            </SheetTrigger>
            <SheetContent
              side="left"
              className="flex w-72 flex-col gap-6 bg-sidebar p-3 text-sidebar-foreground"
            >
              <SheetTitle className="px-2 pt-2">
                <Marca />
              </SheetTitle>
              <div className="flex-1 overflow-y-auto">
                <MenuLateral rol={usuario.rol} onNavegar={() => setMenuAbierto(false)} />
              </div>
              {pieMenu}
            </SheetContent>
          </Sheet>
          <span className="truncate font-semibold">{titulo || "Asistencia"}</span>
        </header>

        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
          {permitido ? (
            children
          ) : (
            <div className="mx-auto mt-16 max-w-sm text-center">
              <Lock className="mx-auto size-8 text-muted-foreground" aria-hidden />
              <h1 className="mt-3 text-lg font-semibold">Sin acceso</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Tu rol no permite ver esta sección.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
