'use client';

import Image from 'next/image';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { publicaciones } from './publicaciones';
import { useEffect, useRef, useState } from 'react';
import styles from './galeria.module.css';
import { archivo, secciones } from './archivo';

const lote = 9;

export default function Galeria() {
  const [filtro, filtrar] = useState('Todas');
  const [cantidad, mostrar] = useState(lote);
  const [indice, seleccionar] = useState<number | null>(null);
  const visor = useRef<HTMLDialogElement>(null);
  const [nuevas, actualizar] = useState<typeof archivo>([]);
  useEffect(() => {
    let consulta:AbortController|undefined;
    async function cargar() {
      if (document.hidden || consulta || visor.current?.open) return;
      const control=new AbortController();
      consulta=control;
      const limite=setTimeout(()=>control.abort(),10000);
      try {
        const fotos=await publicaciones(supabase,control.signal);
        if(!control.signal.aborted && !visor.current?.open) actualizar(fotos);
      } catch { /* La colección histórica funciona sin la consulta remota. */ }
      finally {clearTimeout(limite);consulta=undefined;}
    }
    void cargar();
    const timer=setInterval(cargar,60000);
    window.addEventListener('focus',cargar);
    return () => {consulta?.abort();clearInterval(timer);window.removeEventListener('focus',cargar);};
  },[]);
  const lista = [...nuevas,...archivo].filter(x => filtro === 'Todas' || x.seccion === filtro ||
    (filtro === 'Videos y saludos' && x.duracion));
  const actual = indice === null ? null : lista[indice];
  const mover = (paso: number) => seleccionar(i => i === null ? null : (i + paso + lista.length) % lista.length);

  return <main className={styles.pagina}>
    <div className={styles.contenido}>
      <header>
        <Link href="/" prefetch={false}>← Volver a la filial</Link>
        <Link href="/filial" prefetch={false}>Historia de la filial →</Link>
      </header>
      <p className={styles.etiqueta}>Galería de la filial</p>
      <h1 className="filial-oswald">Nuestra historia <em>en imágenes</em></h1>
      <a className={styles.archivo} href="https://racing-filial-trelew-chanchi.vercel.app/galeria.html" target="_blank" rel="noreferrer">Descargar originales del archivo histórico ↗</a>
      <nav aria-label="Filtrar galería">
        {['Todas', ...secciones].map(nombre => <button key={nombre} aria-pressed={filtro === nombre}
          onClick={() => {filtrar(nombre); mostrar(lote);}}>{nombre}</button>)}
      </nav>
      <p className={styles.contador} role="status">{Math.min(cantidad, lista.length)} de {lista.length} · {filtro === 'Todas' ? 'Fotos y videos' : filtro}</p>
      <div className={styles.grilla}>
        {lista.slice(0,cantidad).map((x,i) => {
          const destacada = !i && filtro === 'Todas';
          return <button key={x.id} className={destacada ? styles.destacada : styles.tarjeta}
            onClick={() => {seleccionar(i); visor.current?.showModal();}}
            aria-label={(x.duracion ? 'Reproducir ' : 'Ampliar ') + x.titulo}>
            <Image unoptimized fill src={destacada && !x.duracion ? x.src : x.mini} alt="" loading={i === 0 ? 'eager' : 'lazy'}/>
            {x.duracion && <span className={styles.play}>▶ &nbsp;{x.duracion}</span>}
            <span className={styles.pie}>
              {destacada && <small>{x.seccion}</small>}
              {x.titulo}
            </span>
          </button>;
        })}
      </div>
      {cantidad < lista.length && <button className={styles.mas} onClick={() => mostrar(c => c + lote)}>Ver más ↓</button>}
      <dialog ref={visor} aria-labelledby="titulo-visor" onClose={() => seleccionar(null)}
        onKeyDown={e => {
          if (e.target instanceof HTMLVideoElement) return;
          if (e.key === 'ArrowLeft') mover(-1);
          if (e.key === 'ArrowRight') mover(1);
        }}>
        {actual && indice !== null && <>
          <div className={styles.barra}>
            <span>{actual.seccion} · {indice+1} / {lista.length}</span>
            <button onClick={() => visor.current?.close()}>Cerrar ×</button>
          </div>
          <div className={styles.marco}>
            {actual.duracion
              ? <video key={actual.id} controls playsInline autoPlay src={actual.src} aria-label={actual.titulo}/>
              : <Image key={actual.id} unoptimized fill loading="eager" src={actual.src} alt={actual.titulo}/>}
          </div>
          <div className={styles.barra}>
            <button aria-label="Anterior" onClick={() => mover(-1)}>←</button>
            <strong id="titulo-visor" aria-live="polite">{actual.titulo}</strong>
            <button aria-label="Siguiente" onClick={() => mover(1)}>→</button>
          </div>
        </>}
      </dialog>
    </div>
  </main>;
}
