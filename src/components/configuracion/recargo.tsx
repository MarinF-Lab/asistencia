"use client";

import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSesion } from "@/lib/auth/sesion";
import { NOMBRES_DIA, type ConfigHorasExtras } from "@/lib/horas-extras/modelo";
import { cargarConfigHE, guardarConfigHE } from "@/lib/horas-extras/servicio";

/** Regla del recargo 100%: días de la semana y feriados. */
export function ConfigRecargo() {
  const { usuario } = useSesion();
  const [config, setConfig] = useState<ConfigHorasExtras | null>(null);
  const [guardado, setGuardado] = useState<ConfigHorasExtras | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    cargarConfigHE()
      .then((c) => {
        setConfig(c);
        setGuardado(c);
      })
      .catch(() => toast.error("No se pudo cargar la regla del 100%"));
  }, []);

  if (!config || !usuario) return <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Cargando" />;
  const cambiado = JSON.stringify(config) !== JSON.stringify(guardado);
  // Orden lunes → domingo
  const orden = [1, 2, 3, 4, 5, 6, 0];

  async function guardar() {
    if (!usuario || !config) return;
    setGuardando(true);
    try {
      const dias = config.dias100.map((d) => NOMBRES_DIA[d].toLowerCase()).join(", ") || "ningún día";
      await guardarConfigHE(usuario, config, `Regla horas extras 100%: ${dias}${config.feriados100 ? " y feriados" : ""}.`);
      setGuardado(config);
      toast.success("Regla guardada");
    } catch {
      toast.error("No se pudo guardar");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div>
        <h3 className="font-medium">Recargo 100%</h3>
        <p className="text-sm text-muted-foreground">
          Días que se sugieren al 100% al registrar. El resto se sugiere al 50%. Siempre se puede cambiar en cada registro.
        </p>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {orden.map((d) => (
          <label key={d} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              checked={config.dias100.includes(d)}
              onChange={(e) =>
                setConfig({
                  ...config,
                  dias100: e.target.checked ? [...config.dias100, d].sort() : config.dias100.filter((x) => x !== d),
                })
              }
            />
            {NOMBRES_DIA[d]}
          </label>
        ))}
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            className="size-4 accent-[var(--primary)]"
            checked={config.feriados100}
            onChange={(e) => setConfig({ ...config, feriados100: e.target.checked })}
          />
          Feriados
        </label>
      </div>
      <Button size="sm" onClick={guardar} disabled={!cambiado || guardando}>
        {guardando ? <Loader2 className="animate-spin" /> : <Save />} Guardar regla
      </Button>
    </section>
  );
}
