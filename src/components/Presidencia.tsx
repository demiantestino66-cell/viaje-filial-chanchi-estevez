'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {fechaCorta,periodo} from '@/lib/cuotas.mjs';
import EnviarAviso from './EnviarAviso';
import { supabase } from '@/lib/supabase';

type Movimiento = {id:string; fecha:string; concepto:string; tipo:string; importe:number; responsable:string; socio?:string; recibo?:number; titular?:string; medio?:string; referencia?:string; motivo?:string; desde:string; meses:number};
type Resumen = {cuotas:number; anulaciones:number; ingresos:number; egresos:number; cantidad:number; movimientos:Movimiento[]};
const pesos=(valor:number)=>valor.toLocaleString('es-AR',{style:'currency',currency:'ARS'});
const hoy=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format(new Date());

function Operaciones(){
  const [mes,setMes]=useState(hoy().slice(0,7));
  const [pagina,paginar]=useState(0);
  const [resumen,setResumen]=useState<Resumen|null>(null);
  const [aviso,setAviso]=useState('');
  const [estado,setEstado]=useState('');
  const [cargando,setCargando]=useState(true);
  const [ocupado,setOcupado]=useState(false);
  const [revision,actualizar]=useState(0);
  const intento=useRef({firma:'',id:''});
  useEffect(()=>{
    let vigente=true;
    async function cargar(){
      setCargando(true);setResumen(null);setAviso('');
      const periodo=mes+'-01';
      const [caja,comunicado]=await Promise.all([supabase.rpc('caja_con_cuotas',{p_mes:periodo,p_pagina:pagina}),supabase.from('avisos_filial').select('mensaje').eq('periodo',periodo).maybeSingle()]);
      if(!vigente)return;
      if(caja.error||comunicado.error)setEstado('No se pudo cargar el período. Revisá la conexión y los permisos.');
      else{setResumen(caja.data);setAviso(comunicado.data?.mensaje??'');}
      setCargando(false);
    }
    void cargar();return ()=>{vigente=false;};
  },[mes,revision,pagina]);
  async function registrar(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const form=e.currentTarget;const datos=new FormData(form);
    const entrada={fecha:String(datos.get('fecha')),tipo:String(datos.get('tipo')),concepto:String(datos.get('concepto')).trim(),importe:String(datos.get('importe'))};
    if(!entrada.fecha.startsWith(mes)){setEstado('Elegí una fecha del mes seleccionado.');return;}
    const firma=JSON.stringify(entrada);
    if(intento.current.firma!==firma)intento.current={firma,id:crypto.randomUUID()};
    setOcupado(true);
    try{
      const {error}=await supabase.from('caja_filial').insert({id:intento.current.id,...entrada});
      if(error&&error.code!=='23505')throw error;
      paginar(0);setEstado('Movimiento registrado.');form.reset();intento.current={firma:'',id:''};actualizar(v=>v+1);
    }catch{setEstado('No se pudo confirmar el movimiento. Reintentá con los mismos datos.');}
    finally{setOcupado(false);}
  }
  async function publicar(e:FormEvent){
    e.preventDefault();setOcupado(true);
    try{
      const {error}=await supabase.from('avisos_filial').upsert({periodo:mes+'-01',mensaje:aviso.trim()});
      setEstado(error?'No se pudo guardar el aviso.':'Aviso guardado para los socios aprobados en Mi cuenta.');
    }finally{setOcupado(false);}
  }
  return <><label>Mes <input type="month" required value={mes} disabled={ocupado} onChange={e=>{if(e.target.value){setMes(e.target.value);paginar(0);setEstado('');}}}/></label>
  {cargando?<p>Cargando…</p>:resumen?<><h3>Caja de la filial</h3><p>Ingresos {pesos(resumen.ingresos)} · Egresos {pesos(resumen.egresos)} · Saldo del mes {pesos(resumen.ingresos-resumen.egresos)}</p>
    <div className="my-4 rounded-xl border border-sky-300/25 bg-sky-950/40 p-4">
      <strong>Cuotas incluidas en el saldo</strong>
      <p>Cobros {pesos(resumen.cuotas)} · Anulaciones {pesos(resumen.anulaciones)} · Neto {pesos(resumen.cuotas-resumen.anulaciones)}</p>
      <p>Para registrar cuotas, buscá al socio en el padrón y elegí «Gestionar y cobrar». Cada recibo ya suma el ingreso a la caja.</p>
      <a href="#padron">Ir al padrón →</a>
    </div>
    <details><summary className="cursor-pointer font-bold">Otros ingresos y egresos</summary>
    <form className="club-form" onSubmit={registrar}><label>Fecha<input type="date" name="fecha" defaultValue={hoy().startsWith(mes)?hoy():mes+'-01'} required/></label><label>Movimiento<select name="tipo"><option>Ingreso</option><option>Egreso</option></select></label><label>Concepto o comprobante<input name="concepto" required maxLength={180}/></label><label>Importe en pesos<input name="importe" type="number" required step="0.01" min="0.01" max="9999999999.99"/></label><button disabled={ocupado}>Registrar movimiento</button></form></details>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p>{resumen.cantidad} movimientos del mes · Página {pagina+1}</p>
      <button disabled={ocupado} onClick={()=>actualizar(v=>v+1)}>Actualizar caja</button>
    </div>
    {resumen.movimientos.map(m=><article className="border-t border-sky-300/20 py-3 text-sm break-words" key={m.id}>
      <strong className={m.tipo==='Ingreso'?'text-emerald-300':'text-amber-300'}>{fechaCorta(m.fecha)} · {m.tipo} · {pesos(m.importe)}</strong>
      {m.recibo ? <><p>{m.motivo?'Anulación':'Cuotas'} · Recibo {m.recibo} · {periodo(m.desde,m.meses)} · {m.medio}</p>
        <Link href={'/admin/'+m.socio+'#cuotas'}>{m.titular} · Ver ficha y recibos</Link>
        {m.referencia && <p>Referencia · {m.referencia}</p>}{m.motivo && <p>Motivo · {m.motivo}</p>}</> : <p>{m.concepto}</p>}
      <p>Registró {m.responsable}</p>
    </article>)}
    {resumen.cantidad>50 && <div className="club-actions">
      <button disabled={ocupado||!pagina} onClick={()=>paginar(pagina-1)}>Anterior</button>
      <button disabled={ocupado||(pagina+1)*50>=resumen.cantidad} onClick={()=>paginar(pagina+1)}>Siguiente</button></div>}
    <form onSubmit={publicar}><h3>Aviso mensual para todos los socios</h3><label>Mensaje para Mi cuenta<input className="w-full" required maxLength={1200} value={aviso} onChange={e=>setAviso(e.target.value)}/></label><div className="club-actions"><button disabled={ocupado}>Guardar aviso del mes</button></div></form><EnviarAviso key={mes} mes={mes}/></>:<button onClick={()=>actualizar(v=>v+1)}>Reintentar</button>}
    <p role="status">{estado}</p></>;
}
export default function Presidencia(){
  const [abierto,setAbierto]=useState(false);
  return <details className="club-panel" onToggle={e=>setAbierto(e.currentTarget.open)}><summary>Caja y avisos de presidencia</summary>{abierto&&<Operaciones/>}</details>;
}
