import { primerEquipo, estadisticas, noticias, type RacingFeed, type Noticia, type Promedio } from './racing';

const limpiar = (texto: string) => texto.replace(/\s+/g, ' ').trim();

export function titulares(html: string, seccion: Noticia['seccion']) {
  const notas: Noticia[] = [];
  for (const enlace of fragmento(html).querySelectorAll('a[href]')) {
    const ruta = enlace.getAttribute('href');
    if (!ruta) continue;
    let url: URL;
    try { url = new URL(ruta, noticias); } catch { continue; }
    if (url.origin !== new URL(noticias).origin || url.username || url.password ||
        !/^\/(?:club|primer-equipo)\/nota\/\d{4}\/\d{2}\/[^/]+\/?$/.test(url.pathname)) continue;
    const href = url.origin + url.pathname;
    const titulo = limpiar(enlace.querySelector('h2,h3')?.textContent ?? '');
    if (titulo && !notas.some(n => n.href === href)) notas.push({ titulo, href, seccion });
    if (notas.length === 6) break;
  }
  return notas;
}

export function promedioOficial(html: string): Promedio | null {
  for (const bloque of fragmento(html).querySelectorAll('.estadisticas.campeonato')) {
    const torneo = limpiar(bloque.querySelector('h2.titulo-seccion')?.textContent ?? '');
    if (!/\b20\d\d\b/.test(torneo)) continue;
    for (const fila of bloque.querySelectorAll('.promedios table tr')) {
      const celdas = Array.from(fila.querySelectorAll('td')).map(td => limpiar(td.textContent ?? ''));
      if (celdas.length !== 5 || !/^Racing( Club)?$/i.test(celdas[2])) continue;
      const puesto = Number(celdas[0].replace(/\.$/, ''));
      const jugados = Number(celdas[3]);
      const valor = celdas[4].replace('.', ',');
      if (Number.isInteger(puesto) && puesto > 0 && Number.isInteger(jugados) && jugados > 0 &&
          /^\d,\d{2,3}$/.test(valor) && Number(valor.replace(',', '.')) <= 3) {
        return { torneo, puesto, jugados, valor };
      }
    }
  }
  return null;
}

// El contenido del template queda inerte. Solo extraemos texto y enlaces del dominio oficial.
function fragmento(html:string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

async function leer<T>(url:string, extraer:(html:string)=>T, respaldo:T, signal:AbortSignal) {
  try {
    const res = await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
    if (res.ok) return extraer(await res.text());
  } catch { /* La otra fuente puede seguir disponible. */ }
  return respaldo;
}

export async function leerRacing(signal:AbortSignal):Promise<RacingFeed> {
  const [equipo,club,promedio] = await Promise.all([
    leer(primerEquipo, html => titulares(html,'Primer equipo'), [], signal),
    leer(noticias, html => titulares(html,'Club'), [], signal),
    leer(estadisticas, promedioOficial, null, signal),
  ]);
  const notas = [...equipo.slice(0,3), ...club, ...equipo.slice(3)]
    .filter((n,i,todas) => todas.findIndex(otra => otra.href === n.href) === i).slice(0,6);
  return {notas,promedio,consultado:new Date().toISOString()};
}
