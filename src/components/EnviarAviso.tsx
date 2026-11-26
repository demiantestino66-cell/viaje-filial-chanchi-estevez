'use client';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
export default function EnviarAviso({mes}:{mes:string}){
  const [ocupado,setOcupado]=useState(false);
  const [mensaje,setMensaje]=useState('');
  async function enviar(){
    if(!window.confirm('¿Enviar por correo el aviso guardado de '+mes+' a los socios aprobados con correo confirmado?'))return;
    setOcupado(true);setMensaje('Preparando los correos…');
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session)throw Error('Volvé a ingresar como comisión.');
      let cantidad=0;
      for(;;){
        const respuesta=await fetch('/api/avisos/enviar',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({mes})});
        const resultado=await respuesta.json();
        if(!respuesta.ok)throw Error(resultado.error||'No se pudo confirmar el envío.');
        cantidad+=resultado.cantidad;
        setMensaje('Aceptados en este envío: '+cantidad+'. Socios sin correo confirmado: '+resultado.sinCorreo+'. Envíos anteriores para revisar: '+resultado.revision+'.');
        if(resultado.cantidad<50)break;
        await new Promise(r=>setTimeout(r,1000));
      }
    }catch(e){setMensaje(e instanceof Error?e.message:'No se pudo completar el envío.');}
    finally{setOcupado(false);}
  }
  return <><button type="button" onClick={enviar} disabled={ocupado}>Enviar aviso guardado por correo</button><p role="status">{mensaje}</p></>;
}
