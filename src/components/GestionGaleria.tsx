'use client';

import EliminarMedio from './EliminarMedio';
import Image from 'next/image';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { secciones } from '@/app/galeria/archivo';
import { esVideo, prepararGaleria } from '@/lib/multimedia';
import { supabase } from '@/lib/supabase';
import { medios } from './Novedades';

type Publicacion = {id:string; titulo:string; categoria:string; miniatura:string; archivo:string; activa:boolean; eliminando:boolean};

async function publicar(file: File, titulo:string, categoria:string, informar:(s:string)=>void) {
  const {medio,mini,duracion} = await prepararGaleria(file,informar);
  informar('Subiendo…');
  const base = 'galeria-' + crypto.randomUUID();
  const archivo = base + (duracion ? '.mp4' : '.jpg');
  const miniatura = base + '-mini.jpg';
  const original = await medios.upload(archivo,medio,{contentType:medio.type});
  if (original.error) throw original.error;
  const portada = await medios.upload(miniatura,mini,{contentType:mini.type});
  if (portada.error) {
    await medios.remove([archivo]);
    throw portada.error;
  }
  const {error} = await supabase.from('galeria_filial').insert({titulo,categoria,archivo,miniatura,duracion});
  if (error) {
    const confirmar = await supabase.from('galeria_filial').select('id').eq('archivo',archivo).maybeSingle();
    if (confirmar.data) return;
    if (!confirmar.error) await medios.remove([archivo,miniatura]);
    throw error;
  }
}

export function VistaPrevia({file}:{file:File}) {
  const ref = useRef<HTMLVideoElement & HTMLImageElement>(null);
  useEffect(()=>{
    const url = URL.createObjectURL(file);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  },[file]);
  return esVideo(file)
    ? <video controls playsInline ref={ref} className="max-h-60 w-full"/>
    // A local object URL is assigned after mount and revoked on unmount.
    // eslint-disable-next-line @next/next/no-img-element
    : <img ref={ref} alt="Vista previa" className="max-h-60 w-full object-contain"/>;
}

export default function GestionGaleria() {
  const [lista,setLista] = useState<Publicacion[]>([]);
  const [edicion,editar] = useState<Publicacion|null>(null);
  const [file,elegir] = useState<File>();
  const [mensaje,avisar] = useState('');
  const [ocupado,trabajando] = useState(false);
  const [revision,refrescar] = useState(0);
  const [fallo,errorLista] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(()=>{
    let vigente = true;
    void supabase.from('galeria_filial').select('id,titulo,categoria,archivo,miniatura,activa,eliminando')
      .order('creado',{ascending:false}).then(({data,error})=>{
        if (!vigente) return;
        errorLista(Boolean(error));
        if (data) setLista(data);
      });
    return ()=>{vigente=false;};
  },[revision]);

  async function cambiar(id:string, valores:Partial<Pick<Publicacion,'titulo'|'categoria'|'activa'>>) {
    const {error} = await supabase.from('galeria_filial').update(valores).eq('id',id).select('id').single();
    if (error) throw error;
  }

  async function ejecutar(tarea:()=>Promise<void>, exito:string) {
    if (ocupado) return;
    trabajando(true);
    avisar('Guardando…');
    try {
      await tarea();

      avisar(exito);
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo guardar. Revisá la conexión y los permisos.');
    } finally { refrescar(n=>n+1); trabajando(false); }
  }

  function guardar(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const datos = new FormData(form);
    const titulo = String(datos.get('titulo')).trim();
    const categoria = String(datos.get('categoria'));
    if (!titulo) return avisar('Ingresá un título.');
    void ejecutar(async()=>{
      if (edicion) await cambiar(edicion.id,{titulo,categoria});
      else await publicar(datos.get('archivo') as File,titulo,categoria,avisar);
      form.reset();
      editar(null);
      elegir(undefined);
    },edicion ? 'Cambios guardados.' : 'Publicado en la galería.');
  }

  return <div ref={panel} className="scroll-mt-24">
    <p>Publicá material autorizado en la galería de la app, sin fecha de cierre. Los archivos son públicos incluso si después los ocultás de la lista. Para borrarlos para siempre, primero elegí Ocultar.</p>
    <form key={edicion?.id ?? 'nueva'} className="club-form" onSubmit={guardar}>
      <label>Título<input name="titulo" required maxLength={140} defaultValue={edicion?.titulo} disabled={ocupado}/></label>
      <label>Sección<select name="categoria" defaultValue={edicion?.categoria} disabled={ocupado} className="w-full rounded-lg bg-slate-900 p-3 text-white">
        {secciones.map(s=><option key={s}>{s}</option>)}
      </select></label>
      {!edicion && <label>Foto JPG, PNG, WebP o video MP4 o MOV de hasta 1 minuto (25 MB)
        <input type="file" name="archivo" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,.mov,.m4v" required disabled={ocupado}
          onChange={e=>{elegir(e.target.files?.[0]); avisar('');}}/></label>}
      {file && file.size <= 25*1024*1024 && <VistaPrevia file={file}/>}
      <button disabled={ocupado}>{ocupado ? 'Guardando…' : edicion ? 'Guardar cambios' : 'Publicar en galería'}</button>
      {edicion && <button type="button" disabled={ocupado} onClick={()=>editar(null)}>Cancelar edición</button>}
    </form>
    <p role="status">{mensaje}</p>
    {fallo && <p role="alert">No se pudo cargar la lista. Volvé a abrir la sección.</p>}
    {lista.map(n=><article key={n.id}>
      {!n.eliminando && <Image unoptimized src={medios.getPublicUrl(n.miniatura).data.publicUrl} width={100} height={80} className="h-20 rounded object-cover" alt=""/>}
      <h3>{n.titulo}</h3><p>{n.categoria} · {n.activa ? 'Visible' : 'Oculta'}</p>
      <div className="club-actions">
        {!n.eliminando && <><button disabled={ocupado} onClick={()=>{editar(n); elegir(undefined); avisar(''); panel.current?.scrollIntoView();}}>Editar</button>
        <button disabled={ocupado} onClick={()=>ejecutar(()=>cambiar(n.id,{activa:!n.activa}),n.activa ? 'Publicación oculta.' : 'Publicación visible.')}>{n.activa ? 'Ocultar' : 'Mostrar'}</button></>}
        <EliminarMedio item={n} ocupado={ocupado} ejecutar={fn=>void ejecutar(async()=>{
          await fn();
          if (edicion?.id===n.id) editar(null);
        },'Publicación y archivos eliminados.')}/>
      </div>
    </article>)}
  </div>;
}
