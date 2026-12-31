'use client';

import {useEffect, useRef, useState} from 'react';
import {supabase} from '@/lib/supabase';

const logo = '/logos/Logo1.png';
const fotos = supabase.storage.from('fotos-socios');
const nombre = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(?:jpe?g|png|webp)$/;

type Props = {
  referencia?: string | null;
  className: string;
  comision?: boolean;
  dni?: string;
  codigo?: string;
  miniatura?: boolean;
};

export function FotoSocio(props: Props) {
  // Desmontar al cambiar de ficha libera la URL temporal sin mostrar la anterior.
  return <Imagen key={props.referencia} {...props} />;
}

function Imagen({referencia, className, comision, dni, codigo, miniatura}: Props) {
  const [src, cambiar] = useState(logo);
  const imagen = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const archivo = referencia?.split('/').at(-1);
    if (!archivo || !nombre.test(archivo) || fotos.getPublicUrl(archivo).data.publicUrl !== referencia) return;
    const control = new AbortController();
    let temporal: string | undefined;
    async function descargar(ruta: string) {
      if (comision) return (await fotos.download(ruta, {}, {cache: 'no-store', signal:control.signal})).data;
      const token = codigo ? null : (await supabase.auth.getSession()).data.session?.access_token;
      if (!codigo && !token) return;
      const respuesta = await fetch('/api/foto-carnet', {
        method:'POST', cache:'no-store', signal:control.signal,
        headers:{'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {})},
        body:JSON.stringify(codigo ? {accion:'portal', dni:dni?.replace(/\D/g,''), codigo:codigo.trim()}
          : {accion:'cuenta'}),
      });
      if (respuesta.ok) return respuesta.blob();
    }
    function cargar() {
      void descargar(archivo!).then(blob => {
        if (!blob || control.signal.aborted || !['image/jpeg','image/png','image/webp'].includes(blob.type)) return;
        temporal = URL.createObjectURL(blob);
        cambiar(temporal);
      }).catch(() => { /* Se mantiene el escudo cuando no hay conexión o permiso. */ });
    }
    let observador: IntersectionObserver | undefined;
    if (miniatura && imagen.current && 'IntersectionObserver' in window) {
      observador = new IntersectionObserver(([entrada]) => {
        if (entrada.isIntersecting) { observador?.disconnect(); cargar(); }
      }, {rootMargin:'120px'});
      observador.observe(imagen.current);
    } else cargar();
    return () => {
      observador?.disconnect();
      control.abort();
      if (temporal) URL.revokeObjectURL(temporal);
    };
  }, [referencia, comision, dni, codigo, miniatura]);
  return <img ref={imagen} src={src} alt="" className={className} onError={() => cambiar(logo)} />;
}
