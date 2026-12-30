'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { clavePublica } from '@/lib/clave-publica-push';
import { useSesion } from '@/lib/use-sesion';

export default function PruebaPrivada(){
  const usuario=useSesion();
  const [local,listo]=useState(false);
  const [mensaje,mostrar]=useState('');
  const [bloqueado,bloquear]=useState(false);
  if(usuario?.email?.toLowerCase()!=='edicionesdemiantestino@gmail.com')return null;
  async function probar(){
    const remoto=local;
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
          reg.active?.postMessage('prueba-android',[canal.port2]);
          setTimeout(()=>resolve(false),500);
        });
      }
      if(!actualizado){mostrar('Actualizá esta pantalla y volvé a intentar.');bloquear(false);return;}
      if(!remoto){
        await reg.showNotification('1 · Prueba local · Filial Trelew',{body:'Si ves este aviso, podés continuar con la prueba a distancia.',icon:'/logos/icon-192.png',tag:'prueba-local'});
        const visibles=await reg.getNotifications({tag:'prueba-local'});
        mostrar('Deslizá desde arriba y buscá el aviso 1 en la cortina de Android. '+(visibles.length?'El sistema lo registró.':'No figura como visible.')+' Si no lo ves, no sigas.');
        listo(true);bloquear(false);return;
      }
      const key=Uint8Array.from(atob(clavePublica.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
      const sub=await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
      const {data,error}=await supabase.rpc('probar_aviso_celular',{p_endpoint:sub.endpoint,p_claves:sub.toJSON().keys});
      if(error)throw error;
      mostrar(data?'¡Listo! Cerrá la app ahora y bloqueá la pantalla. El aviso sale en 45 segundos.':'Ya se pidió el aviso. No se enviará otro.');
    }catch{bloquear(false);mostrar('No pudimos confirmar la prueba. Revisá los permisos y tu conexión.');}
  }
  return <section className="club-panel" id="prueba-privada">
    <h2>Prueba privada</h2>
    <p>Primero revisamos los permisos. Solo si ves el aviso local, pedí el segundo. No te suscribe a los avisos para socios.</p>
    <div className="club-actions"><button disabled={bloqueado} onClick={probar}>{local?'Vi el aviso 1 · Enviar el 2 en 45 segundos':'Mostrar aviso 1 en este Android'}</button></div>
    <p role="status" className="font-bold">{mensaje}</p>
  </section>;
}
