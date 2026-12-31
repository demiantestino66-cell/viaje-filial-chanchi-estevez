// Sólo se aceptan el token de la sesión o las credenciales del portal.
// El navegador nunca indica qué objeto leer o retirar.
const maxFoto = 3 * 1024 * 1024;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const nombreFoto = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(?:jpe?g|png|webp)$/;
const privado = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const estado = status => new Response(null, {status, headers: privado});

export function abrirFoto(uri) {
  if (typeof uri !== 'string' || uri.length > 4 * Math.ceil(maxFoto/3) + 30) return;
  const partes = /^data:image\/(jpeg|png|webp);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(uri);
  if (!partes) return;
  const tipo = partes[1];
  let bytes;
  try { bytes = Uint8Array.from(atob(partes[2]), c=>c.charCodeAt(0)); } catch { return; }
  if (bytes.length > maxFoto || bytes.length < 12) return;
  const firma = (...lista) => lista.every((byte,i)=>bytes[i]===byte);
  if (tipo==='jpeg' && !firma(255,216,255)) return;
  if (tipo==='png' && !firma(137,80,78,71,13,10,26,10)) return;
  if (tipo==='webp' && !(firma(82,73,70,70) && String.fromCharCode(...bytes.slice(8,12))==='WEBP')) return;
  return {bytes, mime:'image/'+tipo, ext:tipo==='jpeg'?'jpg':tipo};
}

export function crearGestor({url, anon, servicio}, enviar=fetch) {
  const prefijo = url+'/storage/v1/object/public/fotos-socios/';
  const sistema = {apikey:servicio,Authorization:'Bearer '+servicio};
  const pedir = (ruta,headers,method='GET',body)=>enviar(url+ruta,{
    headers,method,body,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)
  });
  const rpc = (nombre,headers,datos)=>pedir('/rest/v1/rpc/'+nombre,
    {...headers,'Content-Type':'application/json'},'POST',JSON.stringify(datos));

  return async req=>{
    if(req.method!=='POST') return estado(405);
    if(!url || !anon || !servicio) return estado(503);
    const limite = 4*1024*1024+8192;
    if(Number(req.headers.get('content-length'))>limite) return estado(413);
    const sesion=req.headers.get('authorization')??'';
    const token=/^Bearer [a-zA-Z0-9._-]+$/.test(sesion) && sesion.length<8192;
    const usuario={apikey:anon,Authorization:sesion};
    try {
      let datos;
      try {
        const texto=await req.text();
        if(texto.length>limite) return estado(413);
        datos=JSON.parse(texto);
      } catch { return estado(400); }
      if (!datos || typeof datos!=='object') return estado(400);
      const {accion,dni,codigo}=datos;
      if(accion==='portal'||accion==='cuenta'){
        const portal=accion==='portal';
        if(portal ? !(typeof dni==='string' && /^\d{7,8}$/.test(dni) &&
          typeof codigo==='string' && uuid.test(codigo)) : !token) return estado(403);
        const res=portal ? await rpc('consultar_portal',{apikey:anon},{p_dni:dni,p_codigo:codigo})
          : await rpc('mi_ficha',usuario,{});
        if(!res.ok) return estado(403);
        const ficha=await res.json();
        if(ficha?.estado!=='aprobado' || !ficha.foto_url?.startsWith(prefijo)) return estado(403);
        const ruta=ficha.foto_url.slice(prefijo.length);
        if(!nombreFoto.test(ruta)) return estado(403);
        const foto=await pedir('/storage/v1/object/authenticated/fotos-socios/'+ruta,sistema);
        const tipo=foto.headers.get('content-type')?.split(';')[0];
        if(!foto.ok || !['image/jpeg','image/png','image/webp'].includes(tipo)) return estado(404);
        return new Response(foto.body,{headers:{...privado,'Content-Type':tipo}});
      }
      if(accion!=='alta' || !token) return estado(401);
      const auth=await pedir('/auth/v1/user',usuario);
      if(!auth.ok) return estado(401);
      const user=await auth.json();
      if(!uuid.test(user.id) || user.is_anonymous || !user.email_confirmed_at) return estado(401);
      const {nombre,apellido,localidad,telefono,socioRacing,fotoBase64}=datos;
      const campo=(valor,n)=>typeof valor==='string' && valor.trim() && valor.length<=n;
      if(!campo(nombre,100)||!campo(apellido,100)||!campo(localidad,160)||!campo(telefono,40)
        ||typeof dni!=='string'||!/^\d{7,8}$/.test(dni)||!campo(socioRacing,100)) return estado(400);
      const foto=abrirFoto(fotoBase64);
      if(!foto) return estado(415);
      const ruta=crypto.randomUUID()+'.'+foto.ext;
      const subido=await pedir('/storage/v1/object/fotos-socios/'+ruta,
        {...sistema,'Content-Type':foto.mime,'cache-control':'0','x-upsert':'false'},'POST',foto.bytes);
      if(!subido.ok) return estado(502);
      const alta=await rpc('alta_carnet_privado',sistema,{p_usuario:user.id,p_nombre:nombre,p_apellido:apellido,
        p_localidad:localidad,p_dni:dni,p_telefono:telefono,p_racing:socioRacing,p_foto:prefijo+ruta});
      // Sólo un fallo definitivo o una repetición permiten retirar el archivo nuevo.
      // Ante un corte de red la transacción podría haberse confirmado.
      if(alta.ok && await alta.json()===true) return estado(204);
      if(alta.status>=500) return estado(502);
      const retiro=await pedir('/storage/v1/object/fotos-socios',{...sistema,'Content-Type':'application/json'},
        'DELETE',JSON.stringify({prefixes:[ruta]}));
      if(!retiro.ok) console.warn('Revisar foto de alta incompleta');
      return estado(alta.ok?204:400);
    } catch { return estado(502); }
  };
}
