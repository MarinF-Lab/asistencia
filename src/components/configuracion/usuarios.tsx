"use client";

import { useEffect, useState, type FormEvent } from "react";
import { collection, getDocs } from "firebase/firestore";
import { Loader2, Mail, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { llamarApi } from "@/lib/api-cliente";
import { NOMBRE_ROL } from "@/lib/auth/permisos";
import { useSesion } from "@/lib/auth/sesion";
import { db } from "@/lib/firebase/cliente";
import { COL } from "@/lib/modelo/colecciones";
import { ROLES, type Rol } from "@/lib/modelo/tipos";

interface UsuarioFila {
  uid: string;
  nombre: string;
  email: string;
  rol: Rol;
  supervisor: string | null;
  activo: boolean;
}

const selectClase =
  "h-9 rounded-lg border border-input bg-background px-2.5 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function SelectorSupervisor({
  valor,
  opciones,
  onChange,
  etiqueta,
}: {
  valor: string;
  opciones: string[];
  onChange: (v: string) => void;
  etiqueta: string;
}) {
  return (
    <select aria-label={etiqueta} className={`${selectClase} min-w-0 flex-1`} value={valor} onChange={(e) => onChange(e.target.value)}>
      <option value="">Elige el supervisor del archivo…</option>
      {opciones.map((s) => (
        <option key={s} value={s}>
          {s}
        </option>
      ))}
      {valor && !opciones.includes(valor) && <option value={valor}>{valor}</option>}
    </select>
  );
}

export function ConfigUsuarios() {
  const { usuario, token } = useSesion();
  const [usuarios, setUsuarios] = useState<UsuarioFila[] | null>(null);
  const [supervisores, setSupervisores] = useState<string[]>([]);
  const [version, setVersion] = useState(0);
  const [nuevo, setNuevo] = useState({ nombre: "", email: "", rol: "supervisor" as Rol, supervisor: "" });
  const [creando, setCreando] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    (async () => {
      try {
        const [{ usuarios }, ts] = await Promise.all([
          llamarApi<{ usuarios: UsuarioFila[] }>("/api/usuarios", await token()),
          getDocs(collection(db(), COL.trabajadores)),
        ]);
        if (!vigente) return;
        setUsuarios(usuarios);
        setSupervisores(
          [...new Set(ts.docs.map((d) => d.data().supervisor as string).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")),
        );
      } catch (e) {
        toast.error((e as Error).message);
      }
    })();
    return () => {
      vigente = false;
    };
  }, [token, version]);

  async function crear(e: FormEvent) {
    e.preventDefault();
    if (nuevo.rol === "supervisor" && !nuevo.supervisor) return toast.error("Elige el supervisor vinculado.");
    setCreando(true);
    try {
      await llamarApi("/api/usuarios", await token(), {
        method: "POST",
        body: JSON.stringify({ ...nuevo, supervisor: nuevo.rol === "supervisor" ? nuevo.supervisor : null }),
      });
      toast.success(`Usuario creado. Se envió un correo a ${nuevo.email} para que elija su contraseña.`);
      setNuevo({ nombre: "", email: "", rol: "supervisor", supervisor: "" });
      setVersion((v) => v + 1);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setCreando(false);
    }
  }

  async function cambiar(u: UsuarioFila, cambios: Partial<UsuarioFila>) {
    setOcupado(u.uid);
    try {
      await llamarApi(`/api/usuarios/${u.uid}`, await token(), { method: "PATCH", body: JSON.stringify(cambios) });
      toast.success("Cambios guardados");
      setVersion((v) => v + 1);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  async function reenviar(u: UsuarioFila) {
    setOcupado(u.uid);
    try {
      await llamarApi(`/api/usuarios/${u.uid}/correo`, await token(), { method: "POST" });
      toast.success(`Correo enviado a ${u.email}`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={crear} className="space-y-3 rounded-xl border bg-muted/30 p-3">
        <p className="text-sm font-medium">Nuevo usuario</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input required placeholder="Nombre" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
          <Input required type="email" placeholder="Correo" value={nuevo.email} onChange={(e) => setNuevo({ ...nuevo, email: e.target.value })} />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Rol"
            className={selectClase}
            value={nuevo.rol}
            onChange={(e) => setNuevo({ ...nuevo, rol: e.target.value as Rol })}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {NOMBRE_ROL[r]}
              </option>
            ))}
          </select>
          {nuevo.rol === "supervisor" && (
            <SelectorSupervisor
              etiqueta="Supervisor vinculado"
              valor={nuevo.supervisor}
              opciones={supervisores}
              onChange={(supervisor) => setNuevo({ ...nuevo, supervisor })}
            />
          )}
          <Button type="submit" disabled={creando} className="ml-auto">
            {creando ? <Loader2 className="animate-spin" /> : <UserPlus />} Crear usuario
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          La persona recibirá un correo para elegir su contraseña. Un supervisor solo verá a los trabajadores de ese
          supervisor en el archivo del control de acceso.
        </p>
      </form>

      {!usuarios ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />
      ) : (
        <ul className="divide-y rounded-xl border">
          {usuarios.map((u) => {
            const yo = u.uid === usuario?.uid;
            return (
              <li key={u.uid} className="space-y-2 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {u.nombre} {yo && <span className="text-xs font-normal text-muted-foreground">(tú)</span>}
                      {!u.activo && <span className="ml-2 rounded bg-zinc-200 px-1.5 py-0.5 text-xs font-normal">Desactivado</span>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                  </div>
                  {ocupado === u.uid && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
                  <Button variant="ghost" size="sm" disabled={!!ocupado} onClick={() => reenviar(u)}>
                    <Mail /> Reenviar correo
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Rol de ${u.nombre}`}
                    className={selectClase}
                    value={u.rol}
                    disabled={yo || !!ocupado}
                    onChange={(e) => {
                      const rol = e.target.value as Rol;
                      if (rol === "supervisor") {
                        const s = supervisores[0];
                        if (!s) return toast.error("No hay supervisores en los datos importados.");
                        cambiar(u, { rol, supervisor: s });
                      } else cambiar(u, { rol, supervisor: null });
                    }}
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {NOMBRE_ROL[r]}
                      </option>
                    ))}
                  </select>
                  {u.rol === "supervisor" && (
                    <SelectorSupervisor
                      etiqueta={`Supervisor vinculado de ${u.nombre}`}
                      valor={u.supervisor ?? ""}
                      opciones={supervisores}
                      onChange={(s) => s && cambiar(u, { supervisor: s })}
                    />
                  )}
                  {!yo && (
                    <label className="ml-auto flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--primary)]"
                        checked={u.activo}
                        disabled={!!ocupado}
                        onChange={(e) => cambiar(u, { activo: e.target.checked })}
                      />
                      Activo
                    </label>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
