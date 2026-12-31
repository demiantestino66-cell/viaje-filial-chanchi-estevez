import test from 'node:test';
import assert from 'node:assert/strict';
import {crearGestor, abrirFoto} from '../supabase/functions/fotos-carnet/gestor.mjs';

const url='https://prueba.supabase.co', anon='publica', servicio='privada';
const id=crypto.randomUUID(), codigo=crypto.randomUUID();
const ruta=crypto.randomUUID()+'.png';
const foto_url=url+'/storage/v1/object/public/fotos-socios/'+ruta;
const fotoBase64='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR5kAAAAASUVORK5CYII=';
const alta={accion:'alta',dni:'00000000',nombre:'Prueba',apellido:'Filial',localidad:'Trelew',telefono:'123',socioRacing:'No es socio',fotoBase64};
function escenario(respuestas) {
  const llamadas=[];
  const gestor=crearGestor({url,anon,servicio},async (destino,opciones)=>{
    llamadas.push({destino,...opciones});
    const r=respuestas.shift();
    if(r instanceof Response) return r;
    if(r===undefined) throw new Error('sin red');
    return Response.json(r);
  });
  const enviar=(datos,login=true)=>gestor(new Request(url,{method:'POST',body:JSON.stringify(datos),
    headers:login ? {Authorization:'Bearer sesion'}:{}}));
  return {llamadas,enviar};
}
const usuario={id,email_confirmed_at:'2026-12-29'};
test('Sin sesión o con cuenta sin confirmar no se almacena nada',async()=>{
  const {llamadas,enviar}=escenario([{id},{...usuario,is_anonymous:true}]);
  for(const datos of [alta,{accion:'cuenta'},{accion:'portal',dni:alta.dni}])
    assert.ok([401,403].includes((await enviar(datos,false)).status));
  assert.equal(llamadas.length,0);
  for(let i=0;i<2;i++) assert.equal((await enviar(alta)).status,401);
  assert.equal(llamadas.length,2);
});
test('Formato, firma y límite de 3 MB',()=>{
  assert.equal(abrirFoto(fotoBase64).mime,'image/png');
  assert.ok(!abrirFoto(fotoBase64.replace('png','jpeg')));
  assert.ok(!abrirFoto('data:image/png;base64,'+'x'.repeat(4194400)));
  assert.ok(!abrirFoto('data:image/svg+xml;base64,AAAA'));
});
test('Alta verificada sin aceptar usuario o ruta del navegador',async()=>{
  const {llamadas,enviar}=escenario([usuario,{},true]);
  assert.equal((await enviar({...alta,p_usuario:codigo,foto_url})).status,204);
  const p=JSON.parse(llamadas[2].body);
  assert.equal(p.p_usuario,id);
  assert.notEqual(p.p_foto,foto_url);
  assert.ok(p.p_foto.endsWith(llamadas[1].destino.split('/').at(-1)));
  assert.equal(llamadas[1].headers['x-upsert'],'false');
  assert.equal(llamadas[0].headers.Authorization,'Bearer sesion');
});
test('Alta repetida o rechazada limpia solo el archivo nuevo. Corte incierto conserva la foto',async()=>{
  for (const [resp,status] of [[false,204],[new Response(null,{status:400}),400],[undefined,502]]){
    const {enviar,llamadas}=escenario([usuario,{},resp,{}]);
    assert.equal((await enviar(alta)).status,status);
    if(status===502){assert.equal(llamadas.length,3);continue;}
    assert.equal(llamadas[3].method,'DELETE');
    assert.deepEqual(JSON.parse(llamadas[3].body),{prefixes:[llamadas[1].destino.split('/').at(-1)]});
  }
});
test('La lectura exige aprobación y una referencia interna de la ficha validada',async()=>{
  for(const ficha of [null,{estado:'pendiente',foto_url},{estado:'aprobado',foto_url:foto_url+'/extra'},
    {estado:'aprobado',foto_url:'https://externo.invalid/'+ruta}]){
    const {llamadas,enviar}=escenario([ficha]);
    assert.equal((await enviar({accion:'cuenta',foto_url})).status,403);
    assert.equal(llamadas.length,1);
  }
});
test('Portal y cuenta reciben sólo la imagen, sin caché y sin elegir otra ruta',async()=>{
  for(const accion of ['portal','cuenta']){
    const {llamadas,enviar}=escenario([{estado:'aprobado',foto_url},new Response('foto',{headers:{'content-type':'image/png'}})]);
    const resp=await enviar({accion,dni:alta.dni,codigo,ruta:'otra.png'},accion==='cuenta');
    assert.equal(await resp.text(),'foto');
    assert.ok(llamadas[1].destino.endsWith('/authenticated/fotos-socios/'+ruta));
    assert.match(resp.headers.get('cache-control'),/no-store/);
    assert.ok(llamadas[0].destino.endsWith(accion==='cuenta'?'mi_ficha':'consultar_portal'));
    assert.notEqual(llamadas[0].headers.apikey,servicio);
  }
});
