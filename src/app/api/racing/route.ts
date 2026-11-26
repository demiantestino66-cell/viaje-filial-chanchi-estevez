import { parse } from 'next/dist/compiled/node-html-parser';
import { estadisticas, noticias, type RacingFeed } from '@/lib/racing';

async function pagina(url: string) {
  const res = await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if (!res.ok) throw new Error('Fuente no disponible');
  return parse(await res.text());
}
const limpio = (s:string) => s.replace(/\s+/g,' ').trim();

async function posiciones() {
  const doc = await pagina(estadisticas);
  const tablas: RacingFeed['tablas'] = [];
  let titulo = 'Posiciones';
  for (const el of doc.querySelectorAll('h1,h2,table')) {
    if(el.tagName !== 'TABLE') {
      if(limpio(el.text)) titulo = limpio(el.text);
      continue;
    }
    const filas = el.querySelectorAll('tr').map(tr=>tr.querySelectorAll('td,th').map(td=>limpio(td.text)).filter(Boolean));
    const encabezado = filas.findIndex(f=>f.includes('Equipo') && f.some(c=>/^pts\.?$/i.test(c)));
    if(encabezado < 0) continue;
    const filasDatos = filas.slice(encabezado+1).filter(f=>f.length===10 && /^\d+\.?$/.test(f[0]) && f.slice(2).every(n=>/^[+-]?\d+$/.test(n)));
    if(filasDatos.length) tablas.push({titulo,filas:filasDatos});
  }
  return tablas;
}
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
  const [tablas,notas] = await Promise.allSettled([posiciones(),titulares()]);
  const data: RacingFeed = {tablas:tablas.status==='fulfilled'?tablas.value:[],notas:notas.status==='fulfilled'?notas.value:[],consultado:new Date().toISOString()};
  return Response.json(data,{headers:{'Cache-Control':data.tablas.length && data.notas.length ? 'public, s-maxage=60' : 'no-store'}});
}
