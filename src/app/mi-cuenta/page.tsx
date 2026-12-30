'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '@/lib/supabase';
import { useSesion } from '@/lib/use-sesion';
import { esComision } from '@/lib/comision.mjs';
import type { SocioPortal } from '@/lib/socios';
import CarnetSocio from '@/components/CarnetSocio';
import ConsultaFilial from '@/components/ConsultaFilial';

export default function MiCuenta() {
  const sesion = useSesion();
  if (sesion === undefined) return <main className="club-screen">Consultando sesión…</main>;
  return <Cuenta key={sesion?.id ?? 'invitado'} usuario={sesion?.id ?? null} comision={esComision(sesion)} />;
}

function Cuenta({usuario, comision}: {usuario:string|null; comision:boolean}) {
  const [alta,setAlta]=useState(()=>!usuario && new URLSearchParams(window.location.search).has('alta'));
  const [mensaje,setMensaje]=useState('');
  const [ocupado,setOcupado]=useState(false);
  const [ficha,setFicha]=useState<SocioPortal|null|undefined>(undefined);
  const [avisos,setAvisos]=useState<{periodo:string;mensaje:string}[]>([]);
  const [revision,actualizar]=useState(0);
  useEffect(()=>{
    if(!usuario) return;
    let vigente=true;
    async function consultar(){
      const {data,error}=await supabase.rpc('mi_ficha');
      if(!vigente) return;
      if(error){setFicha(undefined);setMensaje('No se pudo consultar el padrón. Volvé a intentar.');return;}
      setFicha(data);
      if(data?.estado==='aprobado'){
        const respuesta=await supabase.from('avisos_filial').select('periodo,mensaje').order('periodo',{ascending:false}).limit(3);
        if(vigente){setAvisos(respuesta.data??[]);if(respuesta.error)setMensaje('No se pudieron cargar los avisos.');}
      }
    }
    void consultar();
    return ()=>{vigente=false;};
  },[usuario,revision]);
  async function enviar(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setOcupado(true);setMensaje('');
    const campos=new FormData(e.currentTarget);
    try {
      if(usuario){
        const {error}=await supabase.rpc('vincular_ficha',{p_dni:campos.get('dni'),p_codigo:campos.get('codigo')});
        if(error)throw Error('Revisá el DNI y el código privado de la comisión.');
        actualizar(v=>v+1);
      }else{
        const cred={email:String(campos.get('email')).trim(),password:String(campos.get('password'))};
        const {data,error}=alta?await supabase.auth.signUp({...cred,options:{emailRedirectTo:window.location.origin+'/mi-cuenta'}}):await supabase.auth.signInWithPassword(cred);
        if(error)throw Error(alta?'No se pudo crear la cuenta. Revisá el correo y la contraseña.':'Revisá tus credenciales y la confirmación de correo.');
        if(alta&&!data.session)setMensaje('Revisá tu correo para confirmar la cuenta. Después ingresá para completar tu ficha.');
      }
    }catch(err){setMensaje(err instanceof Error?err.message:'Revisá tu conexión.');}
    finally{setOcupado(false);}
  }
  return <main className="club-screen" data-filial-proyecto={process.env.NEXT_PUBLIC_SUPABASE_URL}><section className="club-panel"><Link href="/">← Volver a la filial</Link><p className="club-kicker">Filial Trelew · Chanchi Estévez</p><h1>Mi cuenta de socio</h1>
  {comision && <Link href="/admin">Ir a mi panel de administración →</Link>}
  {!usuario?<><form className="club-form" onSubmit={enviar}>
    <p>La sesión queda iniciada en este dispositivo. Si lo compartís, cerrá sesión al terminar.</p>
    <label>Correo electrónico<input required type="email" name="email" autoComplete="username"/></label>
    <label>Contraseña<input required type="password" name="password" minLength={alta?8:1} autoComplete={alta?'new-password':'current-password'}/></label>
    <button disabled={ocupado}>{alta?'Crear cuenta':'Ingresar'}</button></form>
    {!alta && <Link className="block mb-4 underline" href="/recuperar-clave">Olvidé mi contraseña</Link>}
    <button onClick={()=>{setAlta(!alta);setMensaje('');}}>{alta?'Ya tengo cuenta':'Crear mi usuario'}</button></>:<>
    <Link href="/cambiar-clave">Cambiar contraseña</Link>
    {ficha===undefined?<button onClick={()=>actualizar(v=>v+1)}>Actualizar mi ficha</button>:ficha===null?<><Link href="/registro-socio">Completar mi solicitud de alta →</Link><details><summary>Ya figuro en el padrón</summary><form className="club-form" onSubmit={enviar}><label>DNI<input name="dni" required pattern="[0-9]{7,8}" inputMode="numeric"/></label><label>Código privado de la comisión<input type="password" name="codigo" required/></label><button disabled={ocupado}>Vincular mi ficha</button></form></details></>:ficha.estado==='aprobado'?<><h2>{ficha.nombre} {ficha.apellido}</h2><p>Cuota de la filial · {ficha.cuota_al_dia==='si'?'Al día':'Pendiente'}</p><CarnetSocio socio={ficha} allowPrint={ficha.cuota_al_dia==='si'}/><Link href="/beneficios">Ver convenios</Link><h2>Avisos de presidencia</h2>{avisos.map(a=><p key={a.periodo}><strong>{a.periodo.slice(0,7)}</strong> · {a.mensaje}</p>)}</>:<p>Estado de tu ficha · {ficha.estado==='pendiente'?'Pendiente de aprobación por la comisión':'Baja o solicitud rechazada. Consultá con la comisión.'}</p>}
    <div className="club-actions"><button onClick={async()=>{const {error}=await supabase.auth.signOut({scope:'local'});if(error)setMensaje('No se pudo cerrar la sesión.');}}>Cerrar sesión</button></div></>}
    <p role="status">{mensaje}</p>
    <ConsultaFilial motivo={!usuario ? 'acceso' : ficha?.estado === 'pendiente' ? 'alta' : 'ficha'} />
    </section></main>;
}
