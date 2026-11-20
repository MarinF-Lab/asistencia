"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck, Eye, UserRound } from "lucide-react";
import { Marca } from "@/components/marca";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NOMBRE_ROL } from "@/lib/auth/permisos";
import { mensajeErrorAuth, useSesion } from "@/lib/auth/sesion";
import { ROLES, type Rol } from "@/lib/modelo/tipos";

const ICONO_ROL = { admin: ShieldCheck, supervisor: UserRound, consulta: Eye } as const;
const DESCRIPCION_ROL: Record<Rol, string> = {
  admin: "Ve y edita todo, importa archivos y administra usuarios.",
  supervisor: "Ve solo a sus trabajadores y crea justificaciones.",
  consulta: "Solo lectura.",
};

export default function PaginaIngresar() {
  const { estado, modoDemo, ingresar, ingresarDemo, salir } = useSesion();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (estado.tipo === "autenticado") router.replace("/panel");
  }, [estado, router]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await ingresar(email, clave);
    } catch (err) {
      setError(mensajeErrorAuth(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <Marca className="justify-center" />

        {estado.tipo === "sinRol" ? (
          <Card>
            <CardHeader>
              <CardTitle>Cuenta sin rol asignado</CardTitle>
              <CardDescription>
                Ingresaste como <strong>{estado.email}</strong>, pero aún no tienes un rol. Pide al
                administrador que te asigne uno y vuelve a entrar.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" className="w-full" onClick={() => salir()}>
                Cerrar sesión
              </Button>
            </CardContent>
          </Card>
        ) : modoDemo ? (
          <Card>
            <CardHeader>
              <CardTitle>Modo demostración</CardTitle>
              <CardDescription>
                Firebase aún no está conectado. Elige un rol para recorrer la aplicación.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {ROLES.map((rol) => {
                const Icono = ICONO_ROL[rol];
                return (
                  <button
                    key={rol}
                    type="button"
                    onClick={() => ingresarDemo(rol)}
                    className="flex w-full items-start gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <Icono className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                    <span>
                      <span className="block text-sm font-medium">{NOMBRE_ROL[rol]}</span>
                      <span className="block text-xs text-muted-foreground">
                        {DESCRIPCION_ROL[rol]}
                      </span>
                    </span>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Iniciar sesión</CardTitle>
              <CardDescription>Ingresa con tu correo y contraseña.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={enviar} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Correo</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="clave">Contraseña</Label>
                  <Input
                    id="clave"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={clave}
                    onChange={(e) => setClave(e.target.value)}
                  />
                </div>
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
                <Button type="submit" className="w-full" disabled={enviando || estado.tipo === "cargando"}>
                  {enviando && <Loader2 className="animate-spin" aria-hidden />}
                  Ingresar
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
