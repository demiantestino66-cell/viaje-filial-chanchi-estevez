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

async function conLimite<T>(operacion:Promise<T>):Promise<T> {
  let reloj:number|undefined;
  try {
    return await Promise.race([operacion,new Promise<never>((_,rechazar)=>{
      reloj=window.setTimeout(()=>rechazar(new Error('No hubo respuesta del servicio de notificaciones. Volvé a intentar.')),12000);
    })]);
  } finally { window.clearTimeout(reloj); }
}

async function dispositivo() {
  return conLimite((async()=>{
    await navigator.serviceWorker.register('/sw.js');
    const reg=await navigator.serviceWorker.ready;
    const sub=await reg.pushManager.getSubscription();
    return {reg,sub};
  })());
}

export default function Notificaciones() {
  const [opciones,elegir]=useState<string[]>(Object.keys(temas));
  const [estado,cambiar]=useState<'cargando'|'activo'|'inactivo'|'incompatible'|'error'>('cargando');
  const [revision,revisar]=useState(0);
  const [permiso,actualizarPermiso]=useState<NotificationPermission>('default');
  const [mensaje,informar]=useState('');
  const [ocupado,trabajar]=useState(false);
  useEffect(()=>{
    let vigente=true;
    async function cargar(){
      if(!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)){
        cambiar('incompatible');return;
      }
      const {sub}=await dispositivo();
      const actuales=sub ? await conLimite(preferencias(sub)) : [];
      if(!vigente)return;
      actualizarPermiso(Notification.permission);
      if(actuales.length)elegir(actuales);
      cambiar(actuales.length?'activo':'inactivo');
    }
    function comprobarPermiso(){
      if ('Notification' in window) actualizarPermiso(Notification.permission);
    }
    void cargar().catch(()=>{if(vigente)cambiar('error');});
    window.addEventListener('focus',comprobarPermiso);
    return ()=>{vigente=false;window.removeEventListener('focus',comprobarPermiso);};
  },[revision]);

  async function guardar(apagar=false){
    trabajar(true);
    informar('');
    let nueva:PushSubscription|null=null;
    try {
      if(!apagar && Notification.permission!=='granted'){
        const decision=await Notification.requestPermission();
        actualizarPermiso(decision);
        if(decision!=='granted'){
          if(decision==='default') informar('No se activaron los avisos. Podés volver a intentarlo.');
          return;
        }
      }
      const {reg,sub}=await dispositivo();
      if(apagar){
        if(sub){
          await preferencias(sub,[]);
          // La baja ya está registrada aun si el navegador no libera el permiso.
          await conLimite(sub.unsubscribe()).catch(()=>false);
        }
        cambiar('inactivo');informar('Avisos desactivados en este dispositivo.');
      }else{
        const clave=Uint8Array.from(atob(clavePublica.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
        if(!sub)nueva=await conLimite(reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:clave}));
        await preferencias((sub??nueva)!,opciones);
        cambiar('activo');informar('Avisos guardados en este dispositivo.');
      }
    }catch(e){
      if(nueva)await conLimite(nueva.unsubscribe()).catch(()=>{});
      informar(e instanceof Error && !(e instanceof DOMException)?e.message:'No pudimos cambiar los avisos. Revisá los permisos del navegador.');
    }finally{trabajar(false);}
  }
  const activo=estado==='activo';
  return <div id="notificaciones" className="my-6 rounded-xl border border-sky-300/30 p-4">
    <h2>Notificaciones</h2>
    {estado==='error'?<>
      <p role="alert">No pudimos verificar tus notificaciones. Tus preferencias no cambiaron.</p>
      <div className="club-actions"><button onClick={()=>{cambiar('cargando');revisar(n=>n+1);}}>Reintentar</button></div>
    </>:estado==='incompatible'?<p>En iPhone, agregá la app a la pantalla de inicio y abrila desde su ícono. En otros equipos usá un navegador compatible con avisos.</p>:<>
      <p>{estado==='cargando'?'Consultando permisos…':permiso==='denied'?'Notificaciones bloqueadas en el navegador':activo && permiso==='granted'?'Avisos configurados en este dispositivo':'Desactivadas en este dispositivo'}</p>
      {permiso==='denied'&&<p>Permití las notificaciones de este sitio en el navegador y revisá los permisos de la app en el teléfono. Después volvé a esta pantalla.</p>}
      <p>Elegí los avisos para este dispositivo. Los avisos pueden verse en la pantalla de bloqueo y siguen activos al cerrar sesión.</p>
      {Object.entries(temas).map(([id,nombre])=><label className="flex min-h-11 items-center gap-3" key={id}>
        <input type="checkbox" checked={opciones.includes(id)} disabled={ocupado || estado==='cargando'}
          onChange={e=>elegir(e.target.checked?[...opciones,id]:opciones.filter(t=>t!==id))}/>{nombre}
      </label>)}
      <div className="club-actions">
        <button disabled={ocupado||!opciones.length||estado==='cargando'||permiso==='denied'} onClick={()=>guardar()}>{activo && permiso==='granted'?'Guardar preferencias':'Activar notificaciones'}</button>
        {activo&&<button disabled={ocupado} onClick={()=>guardar(true)}>Desactivar en este dispositivo</button>}
      </div>
      <p role="status">{mensaje}</p>
    </>}
  </div>;
}
