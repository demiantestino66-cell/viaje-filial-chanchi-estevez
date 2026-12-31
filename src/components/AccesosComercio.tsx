'use client';

import {useEffect, useRef, useState, type FormEvent} from 'react';
import {supabase} from '@/lib/supabase';

type Permiso = {
  id:string; alias:string; correo:string; alta:string; otorgo:string;
  baja:string|null; revoco:string|null; verificado:boolean;
};
type Vinculo = {codigo:string; vence:string; correo:string};
const fecha=(iso:string)=>new Date(iso).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires'});

export function useAccesos<T>(consulta:'panel'|'permisos',comercio?:string){
  const [datos,guardar]=useState<T|null>(null);
  const [mensaje,avisar]=useState('');
  const [error,fallo]=useState('');
  const [ocupado,esperar]=useState(false);
  const [revision,revisar]=useState(0);
  const bloqueo=useRef(false);

  function actualizar(){revisar(n=>n+1);}
  useEffect(()=>{
    let vigente=true;
    async function consultar(){
      const {data,error}=await supabase.rpc('acceso_comercio',{p_accion:consulta,p_datos:{comercio}});
      if(!vigente)return;
      if(error||!data){
        guardar(null);
        fallo('No se pudo verificar el acceso. Revisá tu conexión y actualizá antes de continuar.');
      }else guardar(data);
    }
    void consultar();
    window.addEventListener('focus',actualizar);
    return ()=>{vigente=false;window.removeEventListener('focus',actualizar);};
  },[consulta,comercio,revision]);

  async function ejecutar(accion:string,campos:Record<string,unknown>,venta=false){
    if(bloqueo.current)return false;
    bloqueo.current=true;esperar(true);avisar('');fallo('');
    try{
      const {data,error}=await supabase.rpc(venta?'operar_canje':'acceso_comercio',{
        p_accion:accion,p_datos:{comercio,...campos}
      });
      if(error||!data){
        fallo(error?.code==='P0001'?error.message:error?.code==='42501'?'Acceso no autorizado. Consultá a la comisión.':
          'No pudimos verificar la operación. Revisá el registro antes de repetirla.');
        return false;
      }
      avisar(data.mensaje);
      return true;
    }finally{actualizar();bloqueo.current=false;esperar(false);}
  }
  const avisos=<>
    {ocupado && <p role="status">Procesando…</p>}
    {mensaje && <p role="status" className="club-ok">{mensaje}</p>}
    {error && <p role="alert" className="club-warn">{error}</p>}
    {!datos && !error && <p>Consultando accesos…</p>}
  </>;
  return {datos,ejecutar,ocupado,avisos,actualizar:()=>{fallo('');avisar('');actualizar();}};
}

export function Operadores({id,nombre}:{id:string;nombre:string}){
  const {datos,ejecutar,ocupado,avisos,actualizar}=useAccesos<Permiso[]>('permisos',id);
  async function otorgar(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=e.currentTarget;
    const campos=Object.fromEntries(new FormData(form));
    if(window.confirm('¿Habilitar a '+campos.alias+' ('+campos.correo+') para registrar descuentos en '+nombre+'?')
      && await ejecutar('otorgar',campos))form.reset();
  }
  return <fieldset disabled={ocupado} className="min-w-0">
    <h3>Operadores de {nombre}</h3>
    <p>Verificá la identidad con el comercio. Cada persona debe entrar con su propio correo confirmado en <a href="/comercio">Acceso para comercios</a> y generar su código de vinculación. Nunca pidas su contraseña.</p>
    <form className="club-form" onSubmit={otorgar} autoComplete="off">
      <label>Nombre del operador<input name="alias" required minLength={2} maxLength={48} placeholder="Ej. Lucía · turno tarde"/></label>
      <label>Correo confirmado<input type="email" required name="correo"/></label>
      <label>Código de vinculación<input required name="codigo" pattern="[a-fA-F0-9]{12}" maxLength={12} placeholder="12 caracteres"/></label>
      <button disabled={!datos}>Habilitar operador</button>
    </form>
    {avisos}
    <button onClick={actualizar}>Actualizar accesos</button>
    {datos?.length===0 && <p>Todavía no hay operadores en este comercio.</p>}
    {datos?.map(p=><article key={p.id} className="my-3 break-words rounded-xl border border-sky-200/25 p-4">
      <strong>{p.alias} · {p.id.slice(0,8)}</strong>
      <p>{p.correo} · {p.baja?'Revocado':p.verificado?'Habilitado':'Cuenta sin verificar o correo modificado'}</p>
      <small>Alta por {p.otorgo} · {fecha(p.alta)}</small>
      {p.baja?<p>Baja por {p.revoco} · {fecha(p.baja)}</p>:<div>
        <button onClick={()=>{
          if(window.confirm('¿Revocar a '+p.alias+' en '+nombre+'? Se cancelarán sus reservas pendientes. Verificá que no haya cobros en curso.'))
            void ejecutar('revocar',{permiso:p.id});
        }}>Revocar acceso</button>
      </div>}
    </article>)}
  </fieldset>;
}

export function VincularOperador(){
  const [pase,mostrar]=useState<Vinculo|null>(null);
  const [error,fallo]=useState('');
  const [ocupado,esperar]=useState(false);
  useEffect(()=>{
    if(!pase)return;
    const reloj=setTimeout(()=>mostrar(null),Math.max(0,Date.parse(pase.vence)-Date.now()));
    return ()=>clearTimeout(reloj);
  },[pase]);
  async function generar(){
    esperar(true);fallo('');mostrar(null);
    const {data,error}=await supabase.rpc('acceso_comercio',{p_accion:'vincular'});
    esperar(false);
    if(error||!data)fallo(error?.code==='P0001'?error.message:'No se pudo generar el código. Revisá tu conexión.');
    else mostrar(data);
  }
  return <div className="my-4 rounded-xl border border-sky-300/30 p-4">
    <h3>Vincular un comercio</h3>
    <p>Compartí tu correo y este código únicamente con la comisión de la filial. Sirve una vez durante 15 minutos. Al recibir el alta, tocá Actualizar.</p>
    {pase && <div role="status" className="break-all">
      <p>{pase.correo}</p>
      <strong className="font-mono text-2xl tracking-wide text-sky-200">{pase.codigo}</strong>
      <p>Vence el {fecha(pase.vence)} (Argentina).</p>
    </div>}
    {error && <p role="alert">{error}</p>}
    <button onClick={generar} disabled={ocupado}>{pase?'Reemplazar código':'Generar código de vinculación'}</button>
  </div>;
}
