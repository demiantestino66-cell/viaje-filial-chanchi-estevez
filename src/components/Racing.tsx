'use client';

import { useEffect, useState } from 'react';
import { noticias, type RacingFeed } from '@/lib/racing';

export default function Racing({ id = 'actualidad' }: { id?: string }) {
  const [feed,setFeed] = useState<RacingFeed|null>(null);
  const [listo,setListo] = useState(false);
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
  return <section id={id} className="club-panel"><p className="club-kicker">Desde Avellaneda</p><h2>Noticias oficiales</h2>
    {feed?.notas.length ? <div className="club-grid">{feed.notas.map(n=><article key={n.href}><a href={n.href} target="_blank" rel="noreferrer">{n.titulo} ↗</a></article>)}</div> : <p>{listo?'Los titulares están disponibles en el sitio del club.':'Cargando titulares…'}</p>}
    <div className="club-actions"><a href={noticias} target="_blank" rel="noreferrer">Noticias de Racing ↗</a><a href="https://pass.racingclub.com.ar/" target="_blank" rel="noreferrer">RacingPass ↗</a><a href="https://racing-filial-trelew-chanchi.vercel.app" target="_blank" rel="noreferrer">Web de la filial ↗</a></div>
    </section>;
}
