import { parse } from 'next/dist/compiled/node-html-parser';
import { noticias, type RacingFeed } from '@/lib/racing';

async function pagina(url: string) {
  const res = await fetch(url,{next:{revalidate:900},signal:AbortSignal.timeout(8000)});
  if (!res.ok) throw new Error('Fuente no disponible');
  return parse(await res.text());
}
const limpio = (s:string) => s.replace(/\s+/g,' ').trim();

async function titulares() {
  const doc = await pagina(noticias);
  const notas: RacingFeed['notas'] = [];
  for (const a of doc.querySelectorAll('a[href]')) {
    const url = new URL(a.getAttribute('href')!,noticias);
    if(url.origin !== new URL(noticias).origin || !url.pathname.includes('/nota/') || notas.some(n=>n.href===url.href)) continue;
    const titulo = limpio(a.querySelector('h2,h3')?.text || a.text);
    if(titulo) notas.push({titulo,href:url.href});
    if(notas.length===6) break;
  }
  return notas;
}
export async function GET() {
  const notas = await titulares().catch(() => []);
  const data: RacingFeed = { notas, consultado: new Date().toISOString() };
  // Las versiones instaladas antes de la migración todavía esperan este campo.
  return Response.json({ ...data, tablas: [] }, {
    headers: { 'Cache-Control': notas.length ? 'public, s-maxage=900, stale-while-revalidate=900' : 'no-store' },
  });
}
