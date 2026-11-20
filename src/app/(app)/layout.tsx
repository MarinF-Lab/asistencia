import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { ShellApp } from "@/components/shell/shell-app";

/**
 * Todo lo que está bajo (app) requiere sesión: se muestra un cargador hasta que Firebase
 * Auth confirma al usuario en el navegador, así que estas rutas no pueden prerenderizarse
 * de forma instantánea. Se excluyen de la validación de "instant navigation".
 */
export const instant = false;

function Cargando() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-muted-foreground">
      <Loader2 className="size-5 animate-spin" aria-label="Cargando" />
    </div>
  );
}

export default function LayoutApp({ children }: LayoutProps<"/">) {
  // El menú usa usePathname(); en rutas dinámicas (/trabajadores/[rut]) eso solo se conoce
  // en el navegador y Next.js exige un Suspense alrededor.
  return (
    <Suspense fallback={<Cargando />}>
      <ShellApp>{children}</ShellApp>
    </Suspense>
  );
}
