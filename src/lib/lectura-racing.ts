import { parse } from 'next/dist/compiled/node-html-parser';
import { noticias, type Noticia, type Promedio } from './racing';

const limpiar = (texto: string) => texto.replace(/\s+/g, ' ').trim();

export function titulares(html: string, seccion: Noticia['seccion']) {
  const notas: Noticia[] = [];
  for (const enlace of parse(html).querySelectorAll('a[href]')) {
    const ruta = enlace.getAttribute('href');
    if (!ruta || !URL.canParse(ruta, noticias)) continue;
    const url = new URL(ruta, noticias);
    if (url.origin !== new URL(noticias).origin || url.username || url.password ||
        !/^\/(?:club|primer-equipo)\/nota\/\d{4}\/\d{2}\/[^/]+\/?$/.test(url.pathname)) continue;
    const href = url.origin + url.pathname;
    const titulo = limpiar(enlace.querySelector('h2,h3')?.text ?? '');
    if (titulo && !notas.some(n => n.href === href)) notas.push({ titulo, href, seccion });
    if (notas.length === 6) break;
  }
  return notas;
}

export function promedioOficial(html: string): Promedio | null {
  for (const bloque of parse(html).querySelectorAll('.estadisticas.campeonato')) {
    const torneo = limpiar(bloque.querySelector('h2.titulo-seccion')?.text ?? '');
    if (!/\b20\d\d\b/.test(torneo)) continue;
    for (const fila of bloque.querySelectorAll('.promedios table tr')) {
      const celdas = fila.querySelectorAll('td').map(td => limpiar(td.text));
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
