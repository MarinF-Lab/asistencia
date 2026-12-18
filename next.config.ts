import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Oculta el botón "N" de herramientas de Next.js en desarrollo (los errores se siguen mostrando).
  devIndicators: false,
  // La pantalla Consulta se unió a Control: los enlaces guardados llegan a Control.
  async redirects() {
    return [{ source: "/consulta", destination: "/control", permanent: false }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // La app muestra datos solo después de que Firebase Auth confirma la sesión en el
    // navegador, así que las páginas no pueden ser "instantáneas" desde el servidor.
    // Se valida solo donde se declare `export const instant` explícitamente.
    instantInsights: { validationLevel: "manual-warning" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
