import { createClient } from '@supabase/supabase-js';
import { esComision } from '@/lib/comision.mjs';

export async function POST(request:Request){
  const authorization=request.headers.get('authorization');
  if(!authorization?.startsWith('Bearer '))return Response.json({error:'Ingresá como comisión.'},{status:401});
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
  const {data}=await db.auth.getUser(authorization.slice(7));
  if(!esComision(data.user))return Response.json({error:'Se requiere permiso de comisión.'},{status:403});
  const remitente=process.env.FILIAL_EMAIL_FROM, clave=process.env.RESEND_API_KEY;
  if(!remitente||!clave)return Response.json({error:'Falta configurar el remitente verificado y la clave del servicio de correo.'},{status:503});
  const body=await request.json().catch(()=>null);
  if(typeof body?.mes!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(body.mes))return Response.json({error:'Mes inválido.'},{status:400});
  const lote=crypto.randomUUID();
  const {data:envio,error}=await db.rpc('preparar_envio',{p_mes:body.mes+'-01',p_lote:lote});
  if(error)return Response.json({error:'Primero guardá el aviso de un mes vigente.'},{status:400});
  const destinos:string[]=envio.destinos;
  if(destinos.length){
    try{
      const respuesta=await fetch('https://api.resend.com/emails/batch',{method:'POST',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+clave,'Content-Type':'application/json','Idempotency-Key':lote},
        body:JSON.stringify(destinos.map(to=>({from:remitente,to:[to],subject:'Filial Trelew · Aviso de '+body.mes,text:envio.mensaje+'\n\nComisión de la Filial Chanchi Estévez · WhatsApp +54 9 280 458-8309'})))});
      if(!respuesta.ok){
        if(respuesta.status>=400&&respuesta.status<500)await db.rpc('confirmar_envio',{p_lote:lote,p_estado:'rechazado'});
        throw Error();
      }
      const resultado=await db.rpc('confirmar_envio',{p_lote:lote,p_estado:'aceptado'});
      if(resultado.error)throw Error();
    }catch{return Response.json({error:'Envío pendiente de revisión. Verificá el lote '+lote+' con el proveedor antes de reintentarlo.'},{status:502});}
  }
  return Response.json({cantidad:destinos.length,sinCorreo:envio.sin_correo,revision:envio.revision});
}
