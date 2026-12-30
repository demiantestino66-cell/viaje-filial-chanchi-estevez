'use client';

import { useEffect, useState } from 'react';
import { estadisticas, noticias, primerEquipo, type RacingFeed } from '@/lib/racing';

export default function Racing({ id = 'actualidad' }: { id?: string }) {
  const [feed,setFeed] = useState<RacingFeed|null>(null);
  const [listo,setListo] = useState(false);
  useEffect(()=>{
    const controller = new AbortController();
    let pendiente = false;
    let consultado = 0;
    async function cargar() {
      if(document.hidden || pendiente || Date.now() - consultado < 900_000) return;
      pendiente = true;
      consultado = Date.now();
      try {
        const res = await fetch('/api/racing',{signal:controller.signal});
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!controller.signal.aborted) setFeed(data);
      } catch { if (!controller.signal.aborted) setListo(true); }
      finally {pendiente=false; if(!controller.signal.aborted) setListo(true);}
    }
    void cargar();
    const timer = setInterval(cargar,900_000);
    document.addEventListener('visibilitychange',cargar);
    return ()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',cargar);};
  },[]);
  const balance = feed?.promedio;
  return <section id={id} className="club-panel">
    <p className="club-kicker">Desde Avellaneda</p>
    <h2>Noticias oficiales</h2>
    {feed?.notas.length ? <div className="club-grid">{feed.notas.map(n =>
      <article key={n.href}>
        <small>{n.seccion}</small>
        <div><a href={n.href} target="_blank" rel="noreferrer">{n.titulo} ↗</a></div>
      </article>)}</div>
      : listo ? <p>Consultá los titulares en los enlaces oficiales de Racing.</p>
        : <p role="status">Buscando noticias…</p>}
    <div className="club-actions">
      <a href={primerEquipo} target="_blank" rel="noreferrer">Primer equipo ↗</a>
      <a href={noticias} target="_blank" rel="noreferrer">Noticias del club ↗</a>
    </div>
    <div className="rounded-2xl border border-sky-200/20 bg-sky-950/50 p-5">
      <p className="club-kicker">Estadísticas oficiales</p>
      {balance && <>
        <h3>{balance.torneo} · Promedios</h3>
        <p>Racing ocupa el puesto {balance.puesto} de la tabla de promedios con <strong>{balance.valor}</strong> puntos por partido en {balance.jugados} partidos computados.</p>
      </>}
      <a href={estadisticas} target="_blank" rel="noreferrer">Ver estadísticas en Racing Club ↗</a>
    </div>
    {feed && (feed.notas.length > 0 || balance) && <p>Consulta al club · {new Date(feed.consultado).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',dateStyle:'short',timeStyle:'short'})} h (Argentina)</p>}
    <div className="club-actions">
      <a href="https://pass.racingclub.com.ar/" target="_blank" rel="noreferrer">RacingPass ↗</a>
      <a href="https://racing-filial-trelew-chanchi.vercel.app" target="_blank" rel="noreferrer">Web de la filial ↗</a>
    </div>
  </section>;
}
