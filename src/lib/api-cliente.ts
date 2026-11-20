"use client";

/** Llama a una ruta /api/... enviando el ID token del usuario. Lanza Error con el mensaje del servidor. */
export async function llamarApi<T>(
  ruta: string,
  token: string | null,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(ruta, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  const cuerpo = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(cuerpo.error ?? `Error ${res.status}`);
  return cuerpo as T;
}
