'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type Novedad = {
  id: string; titulo: string; archivo: string; desde: string; hasta: string; activa: boolean; tema?: 'viajes'|'novedades';
};
export const medios = supabase.storage.from('novedades-filial');

export default function Novedades() {
  const [noticias, setNoticias] = useState<Novedad[]>([]);
  useEffect(() => {
    let vigente = true;
    let secuencia = 0;
    async function cargar() {
      const consulta = ++secuencia;
      const ahora = new Date().toISOString();
      const { data } = await supabase.from('novedades_filial').select('id,titulo,archivo,desde,hasta,activa,tema')
        .eq('activa', true).lte('desde', ahora).gt('hasta', ahora).order('desde', { ascending: false }).order('titulo');
      if (vigente && consulta === secuencia && data) setNoticias(data);
    }
    void cargar();
    const reloj = window.setInterval(cargar, 30000);
    window.addEventListener('focus', cargar);
    return () => { vigente = false; clearInterval(reloj); window.removeEventListener('focus', cargar); };
  }, []);
  useEffect(() => {
    if (!noticias.length) return;
    const hasta = Math.min(...noticias.map(n => Date.parse(n.hasta)));
    const timeout = window.setTimeout(() => setNoticias(actual => actual.filter(n => Date.parse(n.hasta) > Date.now())), Math.min(2147483647, Math.max(0, hasta - Date.now())));
    return () => clearTimeout(timeout);
  }, [noticias]);
  if (!noticias.length) return null;
  return <section className="club-panel" aria-label="Novedades de la filial">
    <p className="club-kicker">Desde Trelew</p><h2>Novedades de la filial</h2>
    <div className="club-grid">{noticias.map(n => {
      const url = n.archivo.startsWith('campania-') ? '/novedades/' + n.archivo : medios.getPublicUrl(n.archivo).data.publicUrl;
      return <article key={n.id}>{n.tema==='viajes' && <small>Viaje de la filial</small>}<h3>{n.titulo}</h3>{n.archivo.endsWith('.mp4')
        ? <video controls playsInline preload="none" src={url} aria-label={n.titulo} style={{width:'100%'}} />
        : <a href={url} target="_blank" rel="noreferrer" aria-label={'Ampliar ' + n.titulo}>
          <Image unoptimized src={url} width={720} height={960} style={{width:'100%',height:'auto'}} alt={n.titulo} />
        </a>}</article>;
    })}</div>
  </section>;
}
