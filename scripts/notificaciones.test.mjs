// node --test scripts/notificaciones.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const leer = ruta => readFileSync(new URL('../'+ruta,import.meta.url),'utf8');

test('El servicio muestra avisos completos o una alternativa sin salir del sitio',async()=>{
  const eventos={};
  let visto,abierto;
  const self={
    addEventListener:(nombre,fn)=>{eventos[nombre]=fn;},
    registration:{showNotification:async(titulo,opciones)=>{visto={titulo,...opciones};}},
    clients:{openWindow:async ruta=>{abierto=ruta;}},
  };
  runInNewContext(leer('public/sw.js'),{self});
  for (const [data,titulo,destino] of [
    [null,'Filial Trelew','/#actualidad'],
    [{json(){throw new Error('Formato');}},'Filial Trelew','/#actualidad'],
    [{json:()=>({titulo:'Partido',texto:'Hoy',destino:'/#calendario'})},'Partido','/#calendario'],
    [{json:()=>({titulo:'Viaje',texto:'Hoy',destino:'https://example.org'})},'Viaje','/#actualidad']
  ]) {
    let tarea;
    const waitUntil=p=>{tarea=p;};
    visto=abierto=undefined;
    eventos.push({data,waitUntil});
    await tarea;
    assert.equal(visto.titulo,titulo);
    eventos.notificationclick({notification:{...visto,close(){}},waitUntil});
    await tarea;
    assert.equal(abierto,destino);
  }
});

test('El emisor respeta el plazo y procesa respuestas sin tocar la red',async()=>{
  const fuente=leer('supabase/functions/avisos-filial/index.ts').replace(/^\uFEFF?import webpush .*$/m,'');
  let handler,estados;
  const fin=new Date(Date.now()+120000).toISOString();
  const lote=['horarios','previa','viajes','novedades','viajes','previa','novedades'].map((tema,i)=>({
    tema,fin:i===6?'2001-01-01T00:00:00Z':fin,id:String(i),evento:'evento'+i,detalle:'QA',
    endpoint:i===5?'https://example.org/test':'https://fcm.googleapis.com/'+i
  }));
  const prioridades=[],peticiones=[];
  const webpush={generateRequestDetails(sub,payload,opciones){
    prioridades.push(opciones.urgency);
    assert.ok(opciones.TTL>0 && opciones.TTL<=120);
    assert.equal(JSON.parse(payload).texto,'QA');
    return {headers:{},body:new Uint8Array([123,125])};
  }};
  const Deno={env:{get:()=> 'simulado'},serve:fn=>{handler=fn;}};
  async function fetch(url,opciones){
    if(url.endsWith('/rpc/procesar_push_filial')){
      estados=JSON.parse(opciones.body).p_resultados;
      return Response.json(estados?[]:lote);
    }
    peticiones.push(url);
    const i=Number(url.split('/').pop());
    const status=[201,410,429,503,404][i];
    return {status,ok:status===201,body:{cancel:async()=>{if(i===0)throw Error('Cierre tardío');}}};
  }
  runInNewContext(ts.transpile(fuente,{target:ts.ScriptTarget.ES2022}),{webpush,Deno,fetch,Response,URL,AbortSignal});
  const sinPermiso=await handler(new Request('https://example.org',{method:'POST'}));
  assert.equal(sinPermiso.status,403);
  const respuesta=await handler(new Request('https://example.org',{method:'POST',headers:{'x-filial-interno':'a'.repeat(64)}}));
  assert.equal(respuesta.status,200);
  assert.equal(peticiones.length,5);
  assert.deepEqual(prioridades,['high','high','normal','normal','normal']);
  assert.deepEqual(Object.values(estados),['listo','baja','reintentar','reintentar','baja','baja','listo']);
});
