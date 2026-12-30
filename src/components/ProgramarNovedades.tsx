'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { esVideo, prepararGaleria } from '@/lib/multimedia';
import { campos, datosPublicacion, estado, fechaAR, horaArgentina, tipoDe, tipos, type Registro, type Tipo } from '@/lib/agenda';
import EliminarMedio from './EliminarMedio';
import GestionGaleria, { VistaPrevia } from './GestionGaleria';
import { medios, Adjunto } from './Novedades';
import { supabase } from '@/lib/supabase';
import styles from './agenda.module.css';

const extensiones: Record<string,string> = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4'};
const opciones = Object.entries(tipos);

async function publicar(datos: ReturnType<typeof datosPublicacion>, original: File | undefined, informar: (s: string)=>void) {
  const video = original && esVideo(original) ? await prepararGaleria(original,informar) : null;
  // Cada aviso conserva su propio archivo, incluso para versiones anteriores de la app.
  let archivo: Blob | undefined = video?.medio ?? original;
  if (!archivo) {
    const escudo = await fetch('/logos/filial-240.webp');
    if (!escudo.ok) throw new Error('No se pudo cargar el escudo de la filial. Reintentá.');
    archivo = await escudo.blob();
  }
  const extension = extensiones[archivo.type];
  if (!extension || !archivo.size || archivo.size > 25*1024*1024)
    throw new Error('Elegí un JPG, PNG, WebP o un video de hasta 25 MB.');
  informar('Subiendo…');
  const path = (original ? '' : 'escudo-') + crypto.randomUUID() + '.' + extension;
  const subida = await medios.upload(path,archivo,{contentType:archivo.type});
  if (subida.error) throw subida.error;
  const {error} = await supabase.from('novedades_filial').insert({...datos, archivo:path, duracion:video?.duracion ?? null});
  if (error) {
    const confirmacion = await supabase.from('novedades_filial').select('id').eq('archivo',path).maybeSingle();
    if (!confirmacion.data) {
      if (!confirmacion.error) await medios.remove([path]);
      throw error;
    }
  }
}

async function modificar(n: Registro, cambio: ReturnType<typeof datosPublicacion> | { activa: boolean }) {
  const {error} = await supabase.from('novedades_filial')
    .update({...cambio, revision:n.revision+1}).eq('id',n.id).eq('revision',n.revision)
    .eq('eliminando',false).select('id').single();
  if (error) throw new Error('No se pudo guardar. Revisá la conexión y volvé a abrir el aviso por si otro administrador lo modificó.');
}

function Editor() {
  const [file,elegir] = useState<File>();
  const [tipo,setTipo] = useState<Tipo>('novedades');
  const [filtro,filtrar] = useState<Tipo|'todas'>('todas');
  const [lista,setLista] = useState<Registro[]>([]);
  const [edicion,setEdicion] = useState<Registro|null>(null);
  const [inicioNuevo,setInicioNuevo] = useState(() => Date.now());
  const [ahora,reloj] = useState(() => Date.now());
  const [mensaje,setMensaje] = useState('');
  const [ocupado,setOcupado] = useState(false);
  const [revision,setRevision] = useState(0);
  const [errorLista,setErrorLista] = useState(false);
  const [cargada,marcar] = useState(false);
  const editor = useRef<HTMLFormElement>(null);
  useEffect(() => {
    let vigente = true;
    const refrescar = () => { reloj(Date.now()); setRevision(v => v+1); };
    void supabase.from('novedades_filial').select(`${campos},eliminando,revision`)
      .order('desde',{ascending:false}).then(({data,error}) => {
        if (vigente) { setErrorLista(Boolean(error)); if (data) setLista(data); marcar(true); }
      });
    const timer = setInterval(()=>{ if (!document.hidden) refrescar(); },60000);
    window.addEventListener('focus',refrescar);
    return () => { vigente = false; clearInterval(timer); window.removeEventListener('focus',refrescar); };
  },[revision]);

  function abrir(n: Registro|null) {
    elegir(undefined);
    setEdicion(n);
    setTipo(n ? tipoDe(n) : 'novedades');
    setInicioNuevo(Date.now());
    setMensaje('');
    if (n) requestAnimationFrame(()=>editor.current?.scrollIntoView({block:'start'}));
  }
  async function ejecutar(accion:()=>Promise<void>,exito:string) {
    setOcupado(true);
    setMensaje('');
    try {
      await accion();
      setMensaje(exito);
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No se pudo guardar. Revisá la conexión y los permisos de comisión.');
    } finally { reloj(Date.now()); setRevision(v=>v+1); setOcupado(false); }
  }
  function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void ejecutar(async ()=>{
      const datos = datosPublicacion(form);
      if (edicion) await modificar(edicion, datos);
      else await publicar(datos,file,setMensaje);
      abrir(null);
      filtrar('todas');
    },edicion && !edicion.activa ? 'Cambios guardados. El aviso sigue pausado.' : 'Programación guardada para la app y la web.');
  }
  const visibles = lista.filter(n=>filtro==='todas' || filtro===tipoDe(n));
  return <div className={styles.editor}>
    <p>Publicá una sola vez en la app y la web. Usá horarios de Argentina y compartí solo datos públicos.</p>
    <form key={edicion?.id ?? inicioNuevo} ref={editor} onSubmit={guardar}>
      <fieldset disabled={ocupado}>
        <legend>{edicion ? 'Editar publicación' : 'Nueva publicación'}</legend>
        <label>Tipo de publicación
          <select name="tipo" value={tipo} onChange={e=>setTipo(e.target.value as Tipo)}>
            {opciones.map(([clave,nombre])=><option key={clave} value={clave}>{nombre}</option>)}
          </select>
        </label>
        <label>Título<input name="titulo" required maxLength={140} defaultValue={edicion?.titulo}/></label>
        <label className={styles.ancho}>Descripción
          <textarea name="descripcion" rows={3} maxLength={1000} defaultValue={edicion?.descripcion ?? ''}
            placeholder={tipo==='viajes' ? 'Destino, costo, qué incluye y cómo consultar por un lugar' : 'Contá los detalles para los socios'}/>
        </label>
        {tipo !== 'novedades' && <label>{tipo==='viajes'?'Salida del viaje':'Fecha y hora del evento'}
          <input name="fecha_actividad" type="datetime-local" required defaultValue={edicion?.fecha_actividad ? horaArgentina(Date.parse(edicion.fecha_actividad)) : ''}/>
        </label>}
        <label>{tipo==='viajes'?'Punto de encuentro':'Lugar (opcional)'}
          <input name="lugar" maxLength={160} defaultValue={edicion?.lugar ?? ''}/>
        </label>
        {tipo!=='novedades' && <small className={styles.ancho}>El botón de consulta abre WhatsApp con el título y la fecha de la actividad. La comisión confirma los lugares.</small>}
        {!edicion ? <label className={styles.ancho}>Foto o video opcional
          <input name="archivo" onChange={e=>elegir(e.target.files?.[0])} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,.mov,.m4v"/>
          <small>JPG, PNG, WebP, MP4 o MOV. Hasta 25 MB y un minuto de video. Si lo dejás vacío se usa el escudo.</small>
        </label> : <div className={styles.adjunto}><Adjunto n={edicion}/></div>}
        {!edicion && file && file.size <= 25*1024*1024 && <VistaPrevia file={file}/>}
      </fieldset>
      <fieldset disabled={ocupado}>
        <legend>Visibilidad en la app y la web</legend>
        <label>Publicar desde<input name="desde" type="datetime-local" required defaultValue={horaArgentina(edicion ? Date.parse(edicion.desde) : inicioNuevo)}/></label>
        <label>Retirar el aviso<input name="hasta" type="datetime-local" required defaultValue={horaArgentina(edicion ? Date.parse(edicion.hasta) : inicioNuevo+86400000)}/></label>
      </fieldset>
      <div className="club-actions">
        <button type="submit" disabled={ocupado}>{ocupado ? 'Procesando…' : edicion ? 'Guardar cambios' : 'Guardar programación'}</button>
        {edicion && <button type="button" disabled={ocupado} onClick={()=>abrir(null)}>Cancelar edición</button>}
      </div>
    </form>
    <p role="status" className={/guardad|pausada|reactivada|eliminados/.test(mensaje) ? 'club-ok' : mensaje ? 'club-warn' : undefined}>{mensaje}</p>
    <div className={styles.filtros}>
      <h3>Publicaciones de la filial</h3>
      <select aria-label="Filtrar publicaciones" value={filtro} onChange={e=>filtrar(e.target.value as typeof filtro)}>
        <option value="todas">Todas</option>
        {opciones.map(([clave,nombre])=><option key={clave} value={clave}>{nombre}</option>)}
      </select>
    </div>
    {errorLista && <p role="alert">No se pudo actualizar la lista. Revisá la conexión.</p>}
    {cargada && !errorLista && !visibles.length && <p>No hay publicaciones para esta selección.</p>}
    {visibles.map(n => <article key={n.id}>
      <small>{tipos[tipoDe(n)]} · {estado(n,ahora)}</small>
      <h3>{n.titulo}</h3>
      {n.fecha_actividad && <p>{n.tema==='viajes'?'Salida':'Evento'} · {fechaAR(n.fecha_actividad)}</p>}
      {n.lugar && <p>{n.lugar}</p>}
      {n.descripcion && <p className={styles.texto}>{n.descripcion}</p>}
      <p>Visibilidad · {fechaAR(n.desde)} al {fechaAR(n.hasta)}</p>
      <div className="club-actions">{!n.eliminando && <>
        <button disabled={ocupado || !!edicion} onClick={()=>abrir(n)}>Editar</button>
        {(n.activa || Date.parse(n.hasta)>ahora) && <button disabled={ocupado || !!edicion} onClick={()=>ejecutar(()=>modificar(n,{activa:!n.activa}),n.activa?'Publicación pausada.':'Programación reactivada.')}>{n.activa ? 'Pausar' : 'Reactivar'}</button>}
      </>}
      <EliminarMedio item={n} ocupado={ocupado || !!edicion} ejecutar={fn=>ejecutar(fn,'Publicación y archivo eliminados.')}/></div>
      {!n.activa && Date.parse(n.hasta)<=ahora && !n.eliminando && <p>Editá el período para poder reactivar el aviso.</p>}
    </article>)}
  </div>;
}

export default function ProgramarNovedades() {
  const [abierto,setAbierto] = useState(false);
  const [galeria,verGaleria] = useState(false);
  return <div id="publicaciones" className="scroll-mt-24">
    <details className="club-panel" onToggle={e=>setAbierto(e.currentTarget.open)}>
      <summary className="cursor-pointer text-lg font-bold">Novedades, viajes y eventos</summary>
      {abierto && <Editor/>}
    </details>
    <details className="club-panel" onToggle={e=>verGaleria(e.currentTarget.open)}>
      <summary>Subir fotos y videos a la galería</summary>
      {galeria && <GestionGaleria/>}
    </details>
  </div>;
}
