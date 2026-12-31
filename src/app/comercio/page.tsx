'use client';

import Link from 'next/link';
import {useEffect, useState} from 'react';
import {useSesion} from '@/lib/use-sesion';
import {esComision} from '@/lib/comision.mjs';
import {supabase} from '@/lib/supabase';
import {Compra, Fila, type Local, type Operacion} from '@/components/Canjes';
import {useAccesos, VincularOperador} from '@/components/AccesosComercio';

type Comercio=Pick<Local,'id'|'nombre'|'vigente'|'regla'>&{
  permiso:string; alias:string; movimientos:Operacion[];
};

function Mostrador(){
  const {datos,ejecutar,avisos,ocupado,actualizar}=useAccesos<{comercios:Comercio[]}>('panel');
  const [seleccion,elegir]=useState('');
  const locales=datos?.comercios;
  const local=locales?.find(c=>c.permiso===seleccion)??(!seleccion?locales?.[0]:undefined);
  const reservas=local?.movimientos.filter(o=>!o.confirmado)??[];
  const ventas=local?.movimientos.filter(o=>o.confirmado)??[];
  const vence=reservas.length?Math.min(...reservas.map(o=>Date.parse(o.vence))):null;
  useEffect(()=>{
    if(!vence)return;
    const reloj=setTimeout(actualizar,Math.max(2000,vence-Date.now()+300));
    return ()=>clearTimeout(reloj);
  },[vence,actualizar]);
  function operar(accion:string,campos:Record<string,unknown>){
    return ejecutar(accion,{...campos,permiso:local?.permiso},true);
  }
  return <fieldset className="min-w-0" disabled={ocupado}>
    <div className="club-actions">
      <button onClick={actualizar}>Actualizar</button>
      <Link href="/mi-cuenta">Mi cuenta</Link>
    </div>
    {avisos}
    {locales && (locales.length===0?<><p>Tu cuenta todavía no tiene comercios activos asignados.</p><VincularOperador/></>:<>
      <label className="my-3 grid gap-2">Comercio
        <select value={local?.permiso??''} onChange={e=>{elegir(e.target.value);actualizar();}}>
          {!local && <option value="" disabled>Elegí un comercio activo</option>}
          {locales.map(c=><option key={c.permiso} value={c.permiso}>{c.nombre} · {c.alias}</option>)}
        </select>
      </label>
      {local && <>
        {reservas.map(o=><Fila key={o.id} o={o} admin={false} operador accion={operar}/>)}
        {!reservas.length && (local.vigente?
          <Compra key={local.permiso+local.regla?.id} local={local} accion={operar} operador/>:
          <p>El convenio está fuera de vigencia. Consultá a la comisión.</p>)}
        <details className="my-4" key={local.permiso}>
          <summary className="cursor-pointer font-bold text-sky-200">Mis últimas compras confirmadas ({ventas.length})</summary>
          <p>Hasta 20 operaciones de este acceso. Para corregir una compra, informá el número de canje y el ticket a la comisión.</p>
          {ventas.map(o=><Fila key={o.id} o={o} admin={false} operador accion={operar}/>)}
        </details>
      </>}
      <details><summary className="cursor-pointer">Agregar otro comercio</summary><VincularOperador/></details>
    </>)}
  </fieldset>;
}

export default function ComercioPage(){
  const usuario=useSesion();
  const [error,fallo]=useState(false);
  return <main className="club-screen"><section className="club-panel" style={{maxWidth:'42rem'}}>
    <Link href="/beneficios">← Beneficios</Link>
    <p className="club-kicker">Filial Trelew · Comercios adheridos</p>
    <h1>Validar descuento</h1>
    {usuario===undefined?<p>Consultando sesión…</p>:!usuario?<>
      <p>Ingresá con tu cuenta personal. Si es tu primera vez, creá tu usuario, confirmá el correo y volvé a Acceso para comercios. Para operar no necesitás una ficha de socio.</p>
      <div className="club-actions"><Link href="/mi-cuenta">Ingresar</Link><Link href="/mi-cuenta?alta=1">Crear mi usuario</Link></div>
    </>:esComision(usuario)?<Link href="/admin/canjes">Administrar operadores y canjes →</Link>:<>
      <Mostrador key={usuario.id}/>
      <p className="break-all">{usuario.email}</p>
      <button onClick={async()=>fallo(!!(await supabase.auth.signOut({scope:'local'})).error)}>Cerrar sesión</button>
      {error && <p role="alert">No se pudo cerrar la sesión. Volvé a intentar.</p>}
    </>}
  </section></main>;
}
