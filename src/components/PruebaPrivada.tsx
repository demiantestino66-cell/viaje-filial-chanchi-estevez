'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { clavePublica } from '@/lib/clave-publica-push';
import { useSesion } from '@/lib/use-sesion';

export default function PruebaPrivada(){
  const usuario=useSesion();

  const [mensaje,mostrar]=useState('');
  const [bloqueado,bloquear]=useState(false);
  if(usuario?.email?.toLowerCase()!=='edicionesdemiantestino@gmail.com')return null;
  async function probar(){

    if(!/Android/i.test(navigator.userAgent))return mostrar('Abrí el panel en tu celular Android.');
    if(!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window))
      return mostrar('Abrí la app en Chrome para Android, fuera del navegador de WhatsApp.');
    bloquear(true);
    try{
      if(await Notification.requestPermission()!=='granted'){
        mostrar('Habilitá las notificaciones de esta página en los permisos de Chrome.');
        bloquear(false);return;
      }
      mostrar('Preparando el aviso. Esperá antes de cerrar.');
      const registro=await navigator.serviceWorker.register('/sw.js');
      await registro.update();
      const reg=await navigator.serviceWorker.ready;
      let actualizado=false;
      for(let i=0;i<12&&!actualizado;i++){
        actualizado=await new Promise<boolean>(resolve=>{
          const canal=new MessageChannel();
          canal.port1.onmessage=()=>resolve(true);
          reg.active?.postMessage('conexion-android',[canal.port2]);
          setTimeout(()=>resolve(false),500);
        });
      }
      if(!actualizado){mostrar('Actualizá esta pantalla y volvé a intentar.');bloquear(false);return;}
      const key=Uint8Array.from(atob(clavePublica.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
      const sub=await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
      const codigo=crypto.randomUUID();
      if(new URL(sub.endpoint).hostname!=='fcm.googleapis.com'){mostrar('Abrí el panel en Google Chrome en tu Android.');bloquear(false);return;}
      const {data,error}=await supabase.rpc('senal_privada',{p_codigo:codigo,p_endpoint:sub.endpoint,p_claves:sub.toJSON().keys});
      if(error)throw error;
      if(data){
        const canal=new MessageChannel();
        reg.active?.postMessage({pruebaControl:codigo},[canal.port2]);
      }
      mostrar(data?'¡Listo! Cerrá la app y bloqueá el teléfono. El aviso sale en 45 segundos.':'Ya se pidió el aviso. No se enviará otro.');
    }catch{bloquear(false);mostrar('No pudimos confirmar la prueba. Revisá los permisos y tu conexión.');}
  }
  return <section className="club-panel" id="prueba-privada">
    <h2>Prueba privada</h2>
    <p>Usá Chrome en Android. Esta prueba envía un solo aviso a este teléfono. No te suscribe a los avisos para socios.</p>
    <div className="club-actions"><button disabled={bloqueado} onClick={probar}>Probar conexión con Google</button></div>
    <p role="status" className="font-bold">{mensaje}</p>
  </section>;
}
