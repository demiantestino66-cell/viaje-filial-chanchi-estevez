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
      await navigator.serviceWorker.register('/sw.js');
      const reg=await navigator.serviceWorker.ready;
      const key=Uint8Array.from(atob(clavePublica.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
      const sub=await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
      const {data,error}=await supabase.rpc('probar_aviso_celular',{p_endpoint:sub.endpoint,p_claves:sub.toJSON().keys});
      if(error)throw error;
      mostrar(data?'¡Listo! Cerrá la app ahora y bloqueá la pantalla. El aviso sale en 45 segundos.':'Ya se pidió el aviso. No se enviará otro.');
    }catch{bloquear(false);mostrar('No pudimos confirmar la prueba. Revisá los permisos y tu conexión.');}
  }
  return <section className="club-panel" id="prueba-privada">
    <h2>Prueba privada</h2>
    <p>Un único aviso en este Android. No te suscribe a los avisos para socios.</p>
    <div className="club-actions"><button disabled={bloqueado} onClick={probar}>Probar en este celular</button></div>
    <p role="status" className="font-bold">{mensaje}</p>
  </section>;
}
