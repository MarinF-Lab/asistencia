import { describe, expect, it } from "vitest";
import { seccionDeRuta } from "@/components/shell/navegacion";
import { puedeJustificar, puedeVer } from "./permisos";
import { claimsDe, validarCambiosUsuario, validarUsuarioNuevo } from "./usuarios";

describe("permisos por rol", () => {
  it("solo el administrador ve Importar y Configuración", () => {
    expect(puedeVer("admin", "importar")).toBe(true);
    expect(puedeVer("supervisor", "importar")).toBe(false);
    expect(puedeVer("consulta", "configuracion")).toBe(false);
    expect(puedeVer("consulta", "control")).toBe(true);
    expect(puedeVer(null, "panel")).toBe(false);
  });
  it("consulta no puede justificar", () => {
    expect(puedeJustificar("supervisor")).toBe(true);
    expect(puedeJustificar("consulta")).toBe(false);
  });
  it("identifica la sección de una ruta", () => {
    expect(seccionDeRuta("/control")).toBe("control");
    expect(seccionDeRuta("/trabajadores/18426111-1")).toBe("trabajadores");
    expect(seccionDeRuta("/importarx")).toBeNull();
  });
});

describe("validación de usuarios", () => {
  const base = { nombre: " Ana  Pérez ", email: "ANA@campo.cl", clave: "secreta", rol: "consulta" };

  it("normaliza nombre y correo", () => {
    const r = validarUsuarioNuevo(base);
    expect(r).toEqual({
      ok: true,
      valor: { nombre: "Ana Pérez", email: "ana@campo.cl", clave: "secreta", rol: "consulta", supervisor: null },
    });
  });
  it("exige supervisor vinculado para el rol supervisor", () => {
    expect(validarUsuarioNuevo({ ...base, rol: "supervisor" }).ok).toBe(false);
    const r = validarUsuarioNuevo({ ...base, rol: "supervisor", supervisor: "constanza andrea meza araya" });
    expect(r.ok && r.valor.supervisor).toBe("CONSTANZA ANDREA MEZA ARAYA");
  });
  it("rechaza datos inválidos", () => {
    expect(validarUsuarioNuevo({ ...base, email: "malo" }).ok).toBe(false);
    expect(validarUsuarioNuevo({ ...base, clave: "123" }).ok).toBe(false);
    // sin contraseña es válido: se enviará un correo para elegirla
    const sinClave = validarUsuarioNuevo({ ...base, clave: undefined });
    expect(sinClave.ok && sinClave.valor.clave).toBeNull();
    expect(validarUsuarioNuevo({ ...base, rol: "jefe" }).ok).toBe(false);
    expect(validarUsuarioNuevo(null).ok).toBe(false);
  });
  it("al pasar de supervisor a consulta se borra el supervisor", () => {
    const r = validarCambiosUsuario({ rol: "consulta" }, "supervisor");
    expect(r).toEqual({ ok: true, valor: { rol: "consulta", supervisor: null } });
  });
  it("claims solo incluyen supervisor para ese rol", () => {
    expect(claimsDe("admin", "X")).toEqual({ rol: "admin" });
    expect(claimsDe("supervisor", "X")).toEqual({ rol: "supervisor", supervisor: "X" });
  });
});
