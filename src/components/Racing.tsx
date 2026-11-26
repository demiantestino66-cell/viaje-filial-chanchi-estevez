'use client';

import { useEffect, useState } from 'react';
import { estadisticas, noticias, type RacingFeed } from '@/lib/racing';

export default function Racing() {
  const [feed,setFeed] = useState<RacingFeed|null>(null);
  const [listo,setListo] = useState(false);
  const [indice,setIndice] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    let pendiente = false;
    async function cargar() {
      if(document.hidden || pendiente) return;
      pendiente = true;
      try {
        const res = await fetch('/api/racing',{signal:controller.signal});
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!controller.signal.aborted) setFeed(data);
      } catch { if(!controller.signal.aborted) setFeed(null); }
      finally {pendiente=false; if(!controller.signal.aborted) setListo(true);}
    }
    void cargar();
    const timer = setInterval(cargar,60000);
    document.addEventListener('visibilitychange',cargar);
    return ()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',cargar);};
  },[]);
  const tabla = feed?.tablas[indice] ?? feed?.tablas[0];
  return <><section id="fixture" className="club-panel">
    <p className="club-kicker">Primer equipo · Racing Club</p><h2>Tabla de posiciones</h2>
    {tabla ? <>
      <label>Campeonato <select value={feed?.tablas.indexOf(tabla)} onChange={e=>setIndice(Number(e.target.value))}>{feed?.tablas.map((t,i)=><option key={i} value={i}>{t.titulo}</option>)}</select></label>
      <div className="club-table" tabIndex={0} aria-label="Estadísticas por equipo"><table><caption>{tabla.titulo}</caption><thead><tr>{['#','Equipo','Pts','PJ','PG','PE','PP','GF','GC','Dif'].map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{tabla.filas.map((f,i)=><tr key={i} className={/^racing club$/i.test(f[1])?'racing-row':''}>{f.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
      <p>Fuente consultada a las {new Date(feed!.consultado).toLocaleTimeString('es-AR')}. Se revisa cada minuto mientras esta pantalla está abierta.</p>
    </> : <p role="status">{listo?'La tabla no está disponible en la app. Consultá el torneo y sus partidos en Racing Club.':'Consultando las posiciones oficiales…'}</p>}
    <a href={estadisticas} target="_blank" rel="noreferrer">Ver posiciones y fixture en Racing Club ↗</a>
    </section><section id="actualidad" className="club-panel"><p className="club-kicker">Desde Avellaneda</p><h2>Noticias oficiales</h2>
    {feed?.notas.length ? <div className="club-grid">{feed.notas.map(n=><article key={n.href}><a href={n.href} target="_blank" rel="noreferrer">{n.titulo} ↗</a></article>)}</div> : <p>{listo?'Los titulares están disponibles en el sitio del club.':'Cargando titulares…'}</p>}
    <div className="club-actions"><a href={noticias} target="_blank" rel="noreferrer">Noticias de Racing ↗</a><a href="https://pass.racingclub.com.ar/" target="_blank" rel="noreferrer">RacingPass ↗</a><a href="https://racing-filial-trelew-chanchi.vercel.app" target="_blank" rel="noreferrer">Web de la filial ↗</a></div>
    </section></>;
}
