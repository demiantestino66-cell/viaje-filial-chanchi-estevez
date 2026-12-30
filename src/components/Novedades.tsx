'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { campos, fechaAR, tipos, tipoDe, type Novedad } from '@/lib/agenda';
import { WHATSAPP_FILIAL } from './ConsultaFilial';
import styles from './agenda.module.css';

export const medios = supabase.storage.from('novedades-filial');

export function Adjunto({ n }: {n:Novedad}) {
  const url = n.archivo.startsWith('campania-') ? '/novedades/' + n.archivo : medios.getPublicUrl(n.archivo).data.publicUrl;
  if (n.archivo.startsWith('escudo-')) return <Image unoptimized src={url} width={58} height={58} alt="Filial Trelew"/>;
  return n.archivo.endsWith('.mp4')
    ? <video controls playsInline preload="none" src={url} aria-label={n.titulo} style={{width:'100%'}} />
    : <a href={url} target="_blank" rel="noreferrer" aria-label={'Ampliar ' + n.titulo}>
      <Image unoptimized src={url} width={720} height={960} style={{width:'100%',height:'auto'}} alt={n.titulo} />
    </a>;
}

function mensaje(n: Novedad) {
  const asunto = n.tema === 'viajes' ? 'viaje' : 'evento';
  const cuando = n.fecha_actividad ? ' del ' + fechaAR(n.fecha_actividad) : '';
  return '¡Hola, Jony! Quisiera consultar por el ' + asunto + ' «' + n.titulo + '»' + cuando + '.';
}

export default function Novedades({ institucional = false }: { institucional?: boolean }) {
  const [noticias, setNoticias] = useState<Novedad[]>([]);
  useEffect(() => {
    let vigente = true;
    let secuencia = 0;
    async function cargar() {
      const consulta = ++secuencia;
      const ahora = new Date().toISOString();
      const { data } = await supabase.from('novedades_filial').select(campos)
        .eq('activa',true).eq('eliminando',false).lte('desde',ahora).gt('hasta',ahora)
        .order('desde',{ascending:false}).order('titulo').abortSignal(AbortSignal.timeout(12000));
      if (vigente && consulta === secuencia && data) setNoticias(data);
    }
    void cargar();
    const reloj = window.setInterval(cargar,30000);
    window.addEventListener('focus',cargar);
    return () => { vigente = false; clearInterval(reloj); window.removeEventListener('focus',cargar); };
  }, []);
  useEffect(() => {
    if (institucional && window.parent !== window) {
      const viajes = noticias.filter(n=>n.tema==='viajes').map(n=>({
        titulo:n.titulo, fecha:n.fecha_actividad ? fechaAR(n.fecha_actividad) : '', lugar:n.lugar, consulta:mensaje(n),
      }));
      // Algunos navegadores suspenden ResizeObserver si el marco queda fuera de pantalla.
      const alto = document.querySelector('main')?.getBoundingClientRect().height ?? 0;
      window.parent.postMessage({tipo:'altura-novedades-filial',altura:Math.ceil(alto)},'https://racing-filial-trelew-chanchi.vercel.app');
      window.parent.postMessage({tipo:'viajes-filial',viajes},'https://racing-filial-trelew-chanchi.vercel.app');
    }
    if (!noticias.length) return;
    const hasta = Math.min(...noticias.map(n => Date.parse(n.hasta)));
    const timeout = window.setTimeout(() => setNoticias(actual => actual.filter(n => Date.parse(n.hasta) > Date.now())), Math.min(2147483647, Math.max(0, hasta - Date.now())));
    return () => clearTimeout(timeout);
  }, [noticias,institucional]);
  if (!noticias.length) return null;
  return <section className="club-panel" aria-label="Novedades de la filial">
    <p className="club-kicker">Filial Trelew · Horarios de Argentina</p>
    <h2 className="filial-oswald">Novedades y agenda</h2>
    <div className={styles.tarjetas}>{noticias.map(n => {
      const tipo = tipoDe(n);
      return <article key={n.id}>
        <small className="club-kicker">{tipos[tipo]}</small>
        <h3>{n.titulo}</h3>
        {n.fecha_actividad && <p className={styles.fecha}>
          {tipo==='viajes' ? 'Salida · ' : ''}<time dateTime={n.fecha_actividad}>{fechaAR(n.fecha_actividad)}</time>
        </p>}
        {n.lugar && <p><strong>{tipo==='viajes'?'Encuentro':'Lugar'}</strong> · {n.lugar}</p>}
        {n.descripcion && <p className={styles.texto}>{n.descripcion}</p>}
        {tipo!=='novedades' && <div className={styles.consulta}>
          <a target="_blank" rel="noopener noreferrer" href={'https://wa.me/'+WHATSAPP_FILIAL+'?text='+encodeURIComponent(mensaje(n))}>
            Consultar a Jony por WhatsApp ↗
          </a>
          <small>La consulta no reserva un lugar.</small>
        </div>}
        <Adjunto n={n}/>
      </article>;
    })}</div>
  </section>;
}
