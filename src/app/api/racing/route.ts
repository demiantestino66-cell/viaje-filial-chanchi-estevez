import { noticias, primerEquipo, estadisticas, type RacingFeed } from '@/lib/racing';
import { promedioOficial, titulares } from '@/lib/lectura-racing';

async function leer<T>(url: string, extraer: (html: string) => T, respaldo: T) {
  try {
    const res = await fetch(url, {
      cache: 'no-store', signal: AbortSignal.timeout(6500),
      headers: { Accept: 'text/html', 'Accept-Language': 'es-AR,es;q=0.9' },
    });
    if (!res.ok || new URL(res.url).origin !== new URL(url).origin) {
      console.warn('Racing: fuente no disponible', url, res.status);
      return respaldo;
    }
    return extraer(await res.text());
  } catch (error) {
    console.warn('Racing: consulta fallida', url, error instanceof Error ? error.name : 'error');
    return respaldo;
  }
}

export async function GET() {
  const [equipo, club, promedio] = await Promise.all([
    leer(primerEquipo, html => titulares(html, 'Primer equipo'), []),
    leer(noticias, html => titulares(html, 'Club'), []),
    leer(estadisticas, promedioOficial, null),
  ]);
  const notas = [...equipo.slice(0,3), ...club, ...equipo.slice(3)]
    .filter((n,i,todas) => todas.findIndex(otra => otra.href === n.href) === i).slice(0,6);
  const data: RacingFeed = { notas, promedio, consultado: new Date().toISOString() };
  // Los clientes instalados antes de la migración todavía esperan tablas.
  return Response.json({ ...data, tablas: [] }, {
    headers: { 'Cache-Control': notas.length ? 'public, s-maxage=900, stale-while-revalidate=60' : 'public, s-maxage=60' },
  });
}
