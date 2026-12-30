'use client';

import { leerRacing } from '@/lib/lectura-racing';
import { useEffect, useRef, useState } from 'react';
import { estadisticas, noticias, primerEquipo, type RacingFeed } from '@/lib/racing';

export default function Racing({ id = 'actualidad' }: { id?: string }) {
  const seccion = useRef<HTMLElement>(null);
  const [feed,setFeed] = useState<RacingFeed|null>(null);
  const [listo,setListo] = useState(false);
  useEffect(()=>{
    const nodo = seccion.current;
    if (!nodo) return;
    let cerca = false;
    const controller = new AbortController();
    let pendiente = false;
    let consultado = 0;
    async function cargar() {
      if(!cerca || document.hidden || pendiente || Date.now() - consultado < 900_000) return;
      pendiente = true;
      consultado = Date.now();
      try {
        const consulta = new AbortController();
        const cancelar = () => consulta.abort();
        controller.signal.addEventListener('abort',cancelar);
        const limite = setTimeout(cancelar,8500);
        const data = await leerRacing(consulta.signal);
        clearTimeout(limite);
        controller.signal.removeEventListener('abort',cancelar);
        if (controller.signal.aborted) return;
        if (data.notas.length || data.promedio) setFeed(data);
        else {
          const res = await fetch('/api/racing',{signal:controller.signal});
          if (!res.ok) return;
          const copia: RacingFeed = await res.json();
          if (!controller.signal.aborted) setFeed(anterior => anterior ?? copia);
        }
      } catch { /* Los accesos oficiales quedan disponibles. */ }
      finally {pendiente=false; if(!controller.signal.aborted) setListo(true);}
    }
    const observer = new IntersectionObserver(([entrada])=>{
      cerca = entrada.isIntersecting;
      if (cerca) void cargar();
    },{rootMargin:'500px'});
    observer.observe(nodo);
    const timer = setInterval(cargar,60_000);
    document.addEventListener('visibilitychange',cargar);
    return ()=>{observer.disconnect();controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',cargar);};
  },[]);
  const balance = feed?.promedio;
  return <section ref={seccion} id={id} className="club-panel">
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
    {feed && (feed.notas.length > 0 || balance) && <p>Última consulta con datos · {new Date(feed.consultado).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',dateStyle:'short',timeStyle:'short',hour12:false})} (Argentina)</p>}
    <div className="club-actions">
      <a href="https://pass.racingclub.com.ar/" target="_blank" rel="noreferrer">RacingPass ↗</a>
      <a href="https://racing-filial-trelew-chanchi.vercel.app" target="_blank" rel="noreferrer">Web de la filial ↗</a>
    </div>
  </section>;
}
