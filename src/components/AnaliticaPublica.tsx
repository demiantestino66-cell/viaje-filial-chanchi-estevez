"use client";

import { Analytics } from "@vercel/analytics/next";
import { usePathname } from "next/navigation";

const paginasPublicas = new Set(["/", "/beneficios", "/novedades", "/galeria", "/filial"]);

export default function AnaliticaPublica() {
  const ruta = usePathname();
  if (!paginasPublicas.has(ruta)) return null;

  return (
    <Analytics
      beforeSend={(evento) => {
        // El script puede seguir cargado después de una navegación interna.
        const url = new URL(evento.url, window.location.origin);
        if (url.origin !== window.location.origin || !paginasPublicas.has(url.pathname)) return null;
        return { ...evento, url: url.origin + url.pathname };
      }}
    />
  );
}
