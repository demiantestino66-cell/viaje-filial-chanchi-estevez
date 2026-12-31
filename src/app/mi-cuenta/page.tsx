'use client';
import { MisCuotas } from '@/components/Cuotas';
import { MisBeneficios } from '@/components/Canjes';
import Notificaciones from '@/components/Notificaciones';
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
  const [confirmar,setConfirmar]=useState(false);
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
        if(alta&&!data.session)setConfirmar(true);
      }
    }catch(err){setMensaje(err instanceof Error?err.message:'Revisá tu conexión.');}
    finally{setOcupado(false);}
  }
  return <main className="club-screen" data-filial-proyecto={process.env.NEXT_PUBLIC_SUPABASE_URL}><section className="club-panel"><Link href="/">← Volver a la filial</Link><p className="club-kicker">Filial Trelew · Chanchi Estévez</p><h1>{usuario || !alta ? 'Mi cuenta de socio' : confirmar ? 'Confirmá tu correo' : 'Creá tu usuario'}</h1>
  {comision && <Link href="/admin">Ir a mi panel de administración →</Link>}
  {usuario && !comision && <p><Link href="/comercio">Acceso para comercios →</Link> Podés operar sin ficha de socio.</p>}
  {!usuario ? <div className="acceso-socio">
    {confirmar ? <div role="status">
      <p className="club-kicker">Paso 2 de 3</p>
      <p>Abrí el mensaje de la filial y tocá <strong>Confirmar mi correo</strong>. Revisá también el correo no deseado.</p>
      <p>Si el enlace se abre en otro navegador, volvé acá e ingresá con tu correo y contraseña.</p>
    </div> : <>
      {alta && <><p className="club-kicker">Paso 1 de 3</p><p>Después de confirmar tu correo vas a poder vincular tu ficha o solicitar el alta.</p></>}
      <form className="club-form" key={String(alta)} onSubmit={enviar}>
        <label>Correo electrónico<input required type="email" name="email" autoComplete="username"/></label>
        <label>Contraseña<input required type="password" name="password" minLength={alta?8:1} autoComplete={alta?'new-password':'current-password'}/>
          {alta && <small>Usá al menos 8 caracteres.</small>}
        </label>
        <button disabled={ocupado}>{ocupado?'Un momento…':alta?'Crear cuenta':'Ingresar'}</button>
      </form>
      {!alta && <Link href="/recuperar-clave">Olvidé mi contraseña</Link>}
    </>}
    <button className="alternativa" disabled={ocupado} onClick={()=>{setAlta(!alta);setMensaje('');setConfirmar(false);}}>
      {confirmar?'Ya confirmé, ingresar':alta?'Ya tengo cuenta':'Crear mi usuario'}
    </button>
    <p>La sesión queda iniciada en este dispositivo. Si lo compartís, cerrá sesión al terminar.</p>
  </div> : <>
    {ficha===undefined ? <button onClick={()=>{setMensaje('');actualizar(v=>v+1);}}>Actualizar mi ficha</button> : ficha===null ? <div className="acceso-socio">
      <p className="club-kicker">Paso 3 de 3 · Tu ficha</p>
      <details className="opcion-ficha">
        <summary>Ya figuro en el padrón</summary>
        <p>Pedile tu código a Jony por privado si aún no lo tenés. No lo compartas en el grupo.</p>
        <form className="club-form" onSubmit={enviar}>
          <label>DNI sin puntos<input name="dni" required pattern="[0-9]{7,8}" title="Ingresá 7 u 8 números sin puntos" inputMode="numeric"/></label>
          <label>Código privado de la comisión<input type="password" name="codigo" required autoComplete="off"/></label>
          <button disabled={ocupado}>{ocupado?'Vinculando…':'Vincular mi ficha'}</button>
        </form>
      </details>
      <div className="opcion-ficha">
        <strong>Soy nuevo en la filial</strong>
        <p>Solo si todavía no tenés ficha. La comisión revisará tu solicitud.</p>
        <Link href="/registro-socio">Completar mi solicitud de alta →</Link>
      </div>
    </div> :ficha.estado==='aprobado'?<><h2>{ficha.nombre} {ficha.apellido}</h2><p>Cuota de la filial · {ficha.cuota_al_dia==='si'?'Al día':'Pendiente'}</p><CarnetSocio socio={ficha} allowPrint={ficha.cuota_al_dia==='si'}/><Link href="/beneficios">Ver convenios</Link><MisBeneficios/><MisCuotas/><Notificaciones/><h2>Avisos de presidencia</h2>{avisos.map(a=><p key={a.periodo}><strong>{a.periodo.slice(0,7)}</strong> · {a.mensaje}</p>)}</>:<p>Estado de tu ficha · {ficha.estado==='pendiente'?'Pendiente de aprobación por la comisión':'Baja o solicitud rechazada. Consultá con la comisión.'}</p>}
    <div className="club-actions"><Link href="/cambiar-clave">Cambiar contraseña</Link><button onClick={async()=>{const {error}=await supabase.auth.signOut({scope:'local'});if(error)setMensaje('No se pudo cerrar la sesión.');}}>Cerrar sesión</button></div></>}
    {mensaje && <p role="alert" className="club-warn">{mensaje}</p>}
    <ConsultaFilial motivo={!usuario ? 'acceso' : ficha?.estado === 'pendiente' ? 'alta' : 'ficha'} />
    </section></main>;
}
