import { ShellApp } from "@/components/shell/shell-app";

/**
 * Todo lo que está bajo (app) requiere sesión: se muestra un cargador hasta que Firebase
 * Auth confirma al usuario en el navegador, así que estas rutas no pueden prerenderizarse
 * de forma instantánea. Se excluyen de la validación de "instant navigation".
 */
export const instant = false;

export default function LayoutApp({ children }: LayoutProps<"/">) {
  return <ShellApp>{children}</ShellApp>;
}
