'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { clavePublica } from '@/lib/clave-publica-push';

const temas = {novedades:'Novedades de la filial',viajes:'Viajes',horarios:'Horarios confirmados y cambios',previa:'Dos horas antes del partido'};
async function preferencias(sub:PushSubscription, seleccion?:string[]) {
  const {data,error}=await supabase.rpc('preferencias_filial',{
    p_endpoint:sub.endpoint,p_claves:sub.toJSON().keys,p_temas:seleccion??null,
  });
  if(error)throw new Error('No se pudieron guardar los avisos. Revisá tu conexión y tu ficha.');
  return data as string[];
}

export default function Notificaciones() {
  const [opciones,elegir]=useState<string[]>(Object.keys(temas));
  const [estado,cambiar]=useState<'cargando'|'activo'|'inactivo'|'incompatible'>('cargando');
  const [mensaje,informar]=useState('');
  const [ocupado,trabajar]=useState(false);
  useEffect(()=>{
    let vigente=true;
    async function cargar(){
      if(!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)){
        cambiar('incompatible');return;
      }
      await navigator.serviceWorker.register('/sw.js');
      const reg=await navigator.serviceWorker.ready;
      const sub=await reg.pushManager.getSubscription();
      const actuales=sub ? await preferencias(sub) : [];
      if(!vigente)return;
      if(actuales.length)elegir(actuales);
      cambiar(actuales.length?'activo':'inactivo');
    }
    void cargar().catch(()=>{if(vigente){cambiar('inactivo');informar('No pudimos consultar los permisos. Volvé a intentar.');}});
    return ()=>{vigente=false;};
  },[]);

  async function guardar(apagar=false){
    trabajar(true);
    informar('');
    let nueva:PushSubscription|null=null;
    try {
      if(!apagar && await Notification.requestPermission()!=='granted'){
        informar('Para recibir avisos permití las notificaciones en los ajustes de este sitio.');return;
      }
      await navigator.serviceWorker.register('/sw.js');
      const reg=await navigator.serviceWorker.ready;
      const sub=await reg.pushManager.getSubscription();
      if(apagar){
        if(sub){await preferencias(sub,[]);await sub.unsubscribe();}
        cambiar('inactivo');informar('Avisos desactivados en este dispositivo.');
      }else{
        const clave=Uint8Array.from(atob(clavePublica.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
        if(!sub)nueva=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:clave});
        await preferencias((sub??nueva)!,opciones);
        cambiar('activo');informar('Avisos guardados en este dispositivo.');
      }
    }catch(e){
      if(nueva)await nueva.unsubscribe().catch(()=>{});
      informar(e instanceof Error && !(e instanceof DOMException)?e.message:'No pudimos cambiar los avisos. Revisá los permisos del navegador.');
    }finally{trabajar(false);}
  }
  const activo=estado==='activo';
  return <div id="notificaciones" className="my-6 rounded-xl border border-sky-300/30 p-4">
    <h2>Notificaciones</h2>
    {estado==='incompatible'?<p>En iPhone, agregá la app a la pantalla de inicio y abrila desde su ícono. En otros equipos usá un navegador compatible con avisos.</p>:<>
      <p>{estado==='cargando'?'Consultando permisos…':activo?'Activas en este dispositivo':'Desactivadas en este dispositivo'}</p>
      <p>Elegí qué recibir, incluso con la app cerrada. Los avisos pueden verse en la pantalla de bloqueo y siguen activos al cerrar sesión.</p>
      {Object.entries(temas).map(([id,nombre])=><label className="flex min-h-11 items-center gap-3" key={id}>
        <input type="checkbox" checked={opciones.includes(id)} disabled={ocupado || estado==='cargando'}
          onChange={e=>elegir(e.target.checked?[...opciones,id]:opciones.filter(t=>t!==id))}/>{nombre}
      </label>)}
      <div className="club-actions">
        <button disabled={ocupado||!opciones.length||estado==='cargando'} onClick={()=>guardar()}>{activo?'Guardar preferencias':'Activar notificaciones'}</button>
        {activo&&<button disabled={ocupado} onClick={()=>guardar(true)}>Desactivar en este dispositivo</button>}
      </div>
      <p role="status">{mensaje}</p>
    </>}
  </div>;
}
