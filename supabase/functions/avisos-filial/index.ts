import webpush from 'npm:web-push@3.6.7';

const titulos = {
  viajes:'Viaje de la filial',
  novedades:'Novedad de la filial',
  horarios:'Horario de Racing confirmado o actualizado',
  previa:'Racing juega en dos horas',
};
type Aviso = {id:string;evento:string;endpoint:string;claves:{auth:string;p256dh:string};tema:keyof typeof titulos;detalle:string;fin:string};

async function enviar(a:Aviso) {
  const url = new URL(a.endpoint);
  if (url.protocol!=='https:' || url.port || url.username || url.password ||
    !/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(url.hostname)) return 'baja';
  const ttl=Math.floor((Date.parse(a.fin)-Date.now())/1000);
  if (!(ttl>0)) return 'listo';
  const deportivo = a.tema==='horarios' || a.tema==='previa';
  const payload = JSON.stringify({titulo:titulos[a.tema],texto:a.detalle,tag:a.evento,
    destino:deportivo?'/#calendario':'/#actualidad'});
  const req=webpush.generateRequestDetails({endpoint:a.endpoint,keys:a.claves},payload,{
    TTL:ttl,urgency:deportivo?'high':'normal',vapidDetails:{subject:'https://viaje-filial-chanchi-estevez.vercel.app',
    publicKey:Deno.env.get('FILIAL_VAPID_PUBLIC')!,privateKey:Deno.env.get('FILIAL_VAPID_PRIVATE')!},
  });
  const res=await fetch(a.endpoint,{method:'POST',headers:req.headers,body:new Uint8Array(req.body!),redirect:'error',signal:AbortSignal.timeout(7000)});
  // Un fallo al liberar el cuerpo no debe provocar otro envío ya aceptado.
  await res.body?.cancel().catch(()=>{});
  return res.ok?'listo':[404,410].includes(res.status)?'baja':'reintentar';
}

Deno.serve(async req=>{
  const token=req.headers.get('x-filial-interno');
  if(req.method!=='POST'|| !token || !/^[a-f0-9]{64}$/.test(token))return new Response(null,{status:403});
  const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  async function rpc(resultados?:Record<string,string>) {
    const res=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/procesar_push_filial',{
      method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({p_token:token,p_resultados:resultados??null})});
    if(!res.ok)throw new Error('Operación rechazada');
    return await res.json() as Aviso[];
  }
  try {
    const avisos=await rpc();
    const estados:Record<string,string>={};
    for(let i=0;i<avisos.length;i+=10){
      await Promise.all(avisos.slice(i,i+10).map(async a=>{
        estados[a.id]=await enviar(a).catch(()=>'reintentar');
      }));
    }
    if(avisos.length)await rpc(estados);
    return Response.json({procesados:avisos.length,reintentos:Object.values(estados).filter(e=>e==='reintentar').length});
  } catch {return new Response(null,{status:403});}
});
