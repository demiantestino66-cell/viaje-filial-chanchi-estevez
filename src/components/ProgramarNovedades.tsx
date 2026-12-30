'use client';

import { useEffect, useState, type FormEvent } from 'react';
import GestionGaleria, { VistaPrevia } from './GestionGaleria';
import { medios, type Novedad } from './Novedades';
import { supabase } from '@/lib/supabase';

const extensiones: Record<string,string> = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4'};
function horaArgentina(fecha: number) {
  return new Date(fecha - 3 * 3600000).toISOString().slice(0,16);
}
function medirVideo(archivo: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(archivo);
    function terminar() {
      const segundos = video.duration;
      clearTimeout(timeout);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      if (Number.isFinite(segundos) && segundos > 0 && segundos <= 60) resolve(segundos);
      else reject(new Error('Elegí un MP4 reproducible de hasta 60 segundos.'));
    }
    const timeout = setTimeout(terminar, 15000);
    video.preload = 'metadata';
    video.onloadedmetadata = terminar;
    video.onerror = terminar;
    video.src = url;
  });
}

function Editor() {
  const [file,elegir] = useState<File>();
  const [lista,setLista] = useState<Novedad[]>([]);
  const [edicion,setEdicion] = useState<Novedad|null>(null);
  const [inicioNuevo,setInicioNuevo] = useState(() => Date.now());
  const [mensaje,setMensaje] = useState('');
  const [ocupado,setOcupado] = useState(false);
  const [revision,setRevision] = useState(0);
  const [errorLista,setErrorLista] = useState(false);
  useEffect(() => {
    let vigente = true;
    void supabase.from('novedades_filial').select('id,titulo,archivo,desde,hasta,activa')
      .order('desde',{ascending:false}).then(({data,error}) => {
        if (vigente) { setErrorLista(Boolean(error)); if (data) setLista(data); }
      });
    return () => { vigente = false; };
  },[revision]);

  function volverANueva() {
    elegir(undefined);
    setEdicion(null);
    setInicioNuevo(Date.now());
  }

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const datos = new FormData(form);
    const titulo = String(datos.get('titulo')).trim();
    const inicio = Date.parse(datos.get('desde') + ':00-03:00');
    const cierre = Date.parse(datos.get('hasta') + ':00-03:00');
    if (!titulo || !Number.isFinite(inicio) || !Number.isFinite(cierre) || cierre <= inicio) {
      setMensaje('Ingresá un título y un cierre posterior al inicio.');
      return;
    }
    const desde = new Date(inicio).toISOString();
    const hasta = new Date(cierre).toISOString();
    setOcupado(true);
    setMensaje('');
    try {
      if (edicion) {
        const { error } = await supabase.from('novedades_filial').update({titulo,desde,hasta}).eq('id',edicion.id).select('id').single();
        if (error) throw error;
      } else {
        const archivo = datos.get('archivo') as File;
        const extension = extensiones[archivo?.type];
        if (!extension || !archivo.size || archivo.size > 25*1024*1024) throw new Error('Elegí un JPG, PNG, WebP o MP4 de hasta 25 MB.');
        const duracion = extension === 'mp4' ? await medirVideo(archivo) : null;
        const path = crypto.randomUUID() + '.' + extension;
        const subida = await medios.upload(path,archivo,{contentType:archivo.type});
        if (subida.error) throw subida.error;
        const {error} = await supabase.from('novedades_filial').insert({titulo,desde,hasta,archivo:path,duracion});
        if (error) {
          // A network failure can arrive after the insert committed.
          const confirmacion = await supabase.from('novedades_filial').select('id').eq('archivo',path).maybeSingle();
          if (!confirmacion.data) {
            if (!confirmacion.error) await medios.remove([path]);
            throw error;
          }
        }
      }
      form.reset(); volverANueva(); setRevision(v => v+1); setMensaje('Programación guardada.');
    } catch (e) { setMensaje(e instanceof Error ? e.message : 'No se pudo guardar. Revisá la conexión y los permisos de comisión.'); }
    finally { setOcupado(false); }
  }
  async function alternar(n: Novedad) {
    setOcupado(true);
    try {
      const {error} = await supabase.from('novedades_filial').update({activa:!n.activa}).eq('id',n.id).select('id').single();
      if (error) throw error;
      setRevision(v => v+1); setMensaje(n.activa ? 'Publicación pausada.' : 'Programación reactivada.');
    } catch { setMensaje('No se pudo cambiar el estado.'); }
    finally { setOcupado(false); }
  }
  return <>
    <p>Elegí cuándo aparece la novedad y cuándo se retira de la portada de la app y de la web institucional. Horarios de Argentina.</p>
    <form key={edicion?.id ?? inicioNuevo} className="club-form" onSubmit={guardar}>
      <label>Título<input name="titulo" required maxLength={140} defaultValue={edicion?.titulo}/></label>
      {!edicion && <label>Flyer o video de hasta 1 minuto (25 MB)<input name="archivo" onChange={e=>elegir(e.target.files?.[0])} type="file" accept="image/jpeg,image/png,image/webp,video/mp4" required/></label>}
      {!edicion && file && file.size <= 25*1024*1024 && <VistaPrevia file={file}/>}
      <label>Desde<input name="desde" type="datetime-local" required defaultValue={horaArgentina(edicion ? Date.parse(edicion.desde) : inicioNuevo)}/></label>
      <label>Hasta<input name="hasta" type="datetime-local" required defaultValue={horaArgentina(edicion ? Date.parse(edicion.hasta) : inicioNuevo+86400000)}/></label>
      <button disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar programación'}</button>
      {edicion && <button type="button" disabled={ocupado} onClick={volverANueva}>Cancelar edición</button>}
    </form>
    <p role="status">{mensaje}</p>
    {errorLista && <p role="alert">No se pudieron cargar las novedades. Revisá la conexión y la instalación en Supabase.</p>}
    {lista.map(n => <article key={n.id}><h3>{n.titulo}</h3>
      <p>{n.activa ? 'Programación activa' : 'Pausada'} · {horaArgentina(Date.parse(n.desde)).replace('T',' ')} a {horaArgentina(Date.parse(n.hasta)).replace('T',' ')}</p>
      <div className="club-actions"><button disabled={ocupado} onClick={()=>setEdicion(n)}>Editar</button>
      <button disabled={ocupado} onClick={()=>alternar(n)}>{n.activa ? 'Pausar' : 'Reactivar'}</button></div>
    </article>)}
  </>;
}
export default function ProgramarNovedades() {
  const [abierto,setAbierto] = useState(false);
  const [galeria,verGaleria] = useState(false);
  return <div id="publicaciones" className="scroll-mt-24">
    <details className="club-panel" onToggle={e=>verGaleria(e.currentTarget.open)}>
      <summary>Subir fotos y videos a la galería</summary>
      {galeria && <GestionGaleria/>}
    </details>
    <details className="club-panel" onToggle={e=>setAbierto(e.currentTarget.open)}>
    <summary>Programar novedades de la filial</summary>{abierto && <Editor/>}
    </details>
  </div>;
}
