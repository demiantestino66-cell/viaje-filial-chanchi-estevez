'use client';

import { useEffect,useRef } from 'react';
import Novedades from './Novedades';

export default function NovedadesInstitucional() {
  const contenido = useRef<HTMLElement>(null);
  useEffect(() => {
    const elemento = contenido.current;
    if (!elemento || window.parent === window) return;
    const observer = new ResizeObserver(() => {
      window.parent.postMessage({tipo:'altura-novedades-filial',altura:Math.ceil(elemento.getBoundingClientRect().height)},
        'https://racing-filial-trelew-chanchi.vercel.app');
    });
    observer.observe(elemento);
    return () => observer.disconnect();
  },[]);
  return <main ref={contenido} style={{display:'flow-root'}}><Novedades institucional /></main>;
}
