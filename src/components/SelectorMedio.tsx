'use client';

import { useRef, useState, type ChangeEvent } from 'react';

const formatos:Record<string,string> = {
  jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp',
  mp4:'video/mp4', mov:'video/quicktime', m4v:'video/x-m4v',
};
const limite = 25 * 1024 * 1024;
const ayuda = 'No pudimos leer el archivo del teléfono. En Google Fotos, abrilo y elegí Descargar o Guardar en el dispositivo. Después usá «Elegir desde Archivos» y buscá la copia en Descargas o DCIM.';

async function copiar(original: File) {
  const extension = original.name.split('.').pop()?.toLowerCase() ?? '';
  const tipo = !original.type || original.type === 'application/octet-stream' ? formatos[extension] : original.type;
  if (!tipo || !Object.values(formatos).includes(tipo))
    throw new Error('Elegí una foto JPG, PNG o WebP, o un video MP4, MOV o M4V.');
  if (original.size > limite) throw new Error('El archivo supera los 25 MB. Recortalo o elegí otro.');
  if (!original.size) throw new Error(ayuda);
  // Android puede retirar la referencia temporal mientras el administrador completa el formulario.
  // Copiar los bytes ahora evita volver a pedirle el archivo al proveedor para verlo y subirlo.
  const bytes = await original.arrayBuffer().catch(() => { throw new Error(ayuda); });
  if (bytes.byteLength !== original.size) throw new Error(ayuda);
  return new File([bytes],original.name,{type:tipo});
}

export function useArchivoLocal() {
  const [file, guardar] = useState<File>();
  const [leyendo, esperar] = useState(false);
  const [error, informar] = useState('');
  const turno = useRef(0);

  function limpiar() {
    ++turno.current;
    guardar(undefined);
    informar('');
    esperar(false);
  }

  async function elegir(event:ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const original = input.files?.[0];
    if (!original) return;
    limpiar();
    const actual = turno.current;
    esperar(true);
    try {
      const copia = await copiar(original);
      if (actual === turno.current) guardar(copia);
    } catch (e) {
      if (actual === turno.current) informar(e instanceof Error && !(e instanceof DOMException) ? e.message : ayuda);
    } finally {
      if (actual === turno.current) {
        input.value = '';
        esperar(false);
      }
    }
  }
  return {file, leyendo, error, elegir, limpiar, bloqueado:leyendo || !!error};
}

export function SelectorMedio({seleccion,opcional=false,ocupado,alElegir}:{
  seleccion:ReturnType<typeof useArchivoLocal>; opcional?:boolean; ocupado:boolean; alElegir:()=>void;
}) {
  const alternativo = useRef<HTMLInputElement>(null);
  const {file,leyendo,error,elegir,limpiar} = seleccion;
  function cambiar(event:ChangeEvent<HTMLInputElement>) {
    alElegir();
    void elegir(event);
  }
  return <div className="min-w-0 space-y-2">
    <label className="grid min-w-0 gap-2">Foto o video{opcional ? ' opcional' : ''}
      <input type="file" name="archivo" className="w-full" disabled={ocupado}
        accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/x-m4v,.mov,.m4v,.mp4" onChange={cambiar}/>
    </label>
    <small className="block">JPG, PNG, WebP, MP4 o MOV. Hasta 25 MB y un minuto de video.{opcional && ' Sin adjunto se usa el escudo.'}</small>
    <input type="file" ref={alternativo} hidden disabled={ocupado} onChange={cambiar} aria-label="Archivo del dispositivo"/>
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={ocupado} onClick={()=>alternativo.current?.click()}>Elegir desde Archivos</button>
      {(file || leyendo || error) && <button type="button" disabled={ocupado} onClick={()=>{limpiar();alElegir();}}>{leyendo ? 'Cancelar lectura' : 'Quitar archivo'}</button>}
    </div>
    <div role="status" className="break-words text-sm">
      {leyendo && 'Leyendo el archivo… Mantené abierta la app.'}
      {file && <span>Listo para publicar · {file.name} · {(file.size/1048576).toLocaleString('es-AR',{maximumFractionDigits:2})} MB</span>}
    </div>
    {error && <p role="alert" className="club-warn">{error}</p>}
  </div>;
}
