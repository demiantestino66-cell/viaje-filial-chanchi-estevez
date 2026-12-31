'use client';

import {useEffect, useRef, useState, type FormEvent} from 'react';
import {supabase} from '@/lib/supabase';
import {fechaCorta, hoyArg, mesMas, periodo, pesos, superpuesto, totalCuotas} from '@/lib/cuotas.mjs';

type Pago = {
  id:string; recibo:number; titular:string; numero:string|null; fecha:string; desde:string;
  meses:number; importe:number; medio:string; referencia?:string; responsable?:string; creado?:string;
  anulado:boolean; motivo?:string; fecha_anulacion:string|null; anulo?:string; anulado_en?:string;
};
type Cuenta = {
  inicio:string|null; pendiente:string|null; cuota_al_dia:string; fecha_deuda:string|null; pagos:Pago[];
};
type Props = {
  id?:string; titular?:string; aprobado?:boolean; bloqueado?:boolean;
  sincronizar?:(estado:Cuenta)=>void;
};

function hora(iso:string) {
  return new Date(iso).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',dateStyle:'short',timeStyle:'short'});
}

function Comprobante({p}:{p:Pago}) {
  const recibo=String(p.recibo).padStart(6,'0');
  const texto=[
    'Filial Trelew · Chanchi Estévez',
    'Recibo interno de cuotas N.º '+recibo+(p.anulado?' · ANULADO':''),
    p.titular+(p.numero?' · Socio '+p.numero:''),
    'Fecha de cobro '+fechaCorta(p.fecha),
    'Período '+periodo(p.desde,p.meses),
    p.meses+' × '+pesos(p.importe/p.meses)+' · '+p.medio,
    'Total '+pesos(p.importe),
    ...(p.fecha_anulacion?['Anulado el '+fechaCorta(p.fecha_anulacion)]:[]),
    'Comprobante interno de la filial. Sin valor fiscal.',
  ];
  function descargar(){
    const enlace=document.createElement('a');
    enlace.href=URL.createObjectURL(new Blob(['\uFEFF'+texto.join('\r\n')],{type:'text/plain;charset=utf-8'}));
    enlace.download='Filial-Trelew-recibo-'+recibo+(p.anulado?'-anulado':'')+'.txt';
    enlace.click();
    setTimeout(()=>URL.revokeObjectURL(enlace.href),1000);
  }
  return <div className="min-w-0 break-words">
    <strong className={p.anulado?'text-amber-300':'text-sky-200'}>N.º {recibo} · {p.anulado?'Anulado':'Cobrado'} · {pesos(p.importe)}</strong>
    <p>{fechaCorta(p.fecha)} · {p.medio} · {periodo(p.desde,p.meses)}<br/>{p.meses} × {pesos(p.importe/p.meses)}</p>
    {p.responsable && <p>Registró {p.responsable} {p.creado && '· '+hora(p.creado)} {p.referencia && '· Ref. '+p.referencia}</p>}
    {p.fecha_anulacion && <p>Anulación · {p.anulo} {p.anulado_en?hora(p.anulado_en):fechaCorta(p.fecha_anulacion)} {p.motivo && '· '+p.motivo}</p>}
    <button type="button" onClick={descargar}>Descargar recibo {p.anulado?'anulado':''}</button>
  </div>;
}

export function MisCuotas(){
  const [abierto,abrir]=useState(false);
  return <details className="my-5 rounded-xl border border-sky-300/25 p-4" onToggle={e=>abrir(e.currentTarget.open)}>
    <summary className="cursor-pointer font-bold text-sky-200">Mis cuotas y recibos</summary>
    {abierto && <Cuotas/>}
  </details>;
}

export function Cuotas({id,titular,aprobado,bloqueado,sincronizar}:Props){
  const [cuenta,setCuenta]=useState<Cuenta|null>(null);
  const [revision,actualizar]=useState(0);
  const [cargando,cargar]=useState(true);
  const [guardando,guardar]=useState(false);
  const [aviso,informar]=useState('');
  const [error,fallo]=useState('');
  const [desde,mes]=useState('');
  const [cantidad,meses]=useState(1);
  const [monto,importe]=useState('');
  const [fecha,dia]=useState(hoyArg);
  const [medio,metodo]=useState('Efectivo');
  const [ref,referencia]=useState('');
  const [anulando,seleccionar]=useState('');
  const [motivo,justificar]=useState('');
  const intento=useRef({firma:'',id:''});
  const enviando=useRef(false);
  useEffect(()=>{
    let vigente=true;
    async function leer(){
      cargar(true);
      const {data,error}=await supabase.rpc('historial_cuotas',{p_socio:id??null});
      if(!vigente)return;
      cargar(false);
      if(error||!data){setCuenta(null);fallo('No se pudo consultar el historial. Actualizá antes de registrar un pago.');return;}
      setCuenta(data);
      sincronizar?.(data);
      mes((data.pendiente || data.fecha_deuda || hoyArg()).slice(0,7));
    }
    void leer();
    return ()=>{vigente=false;};
  },[id,revision,sincronizar]);

  const total=totalCuotas(monto,cantidad);
  const repetido=superpuesto(cuenta?.pagos??[],desde,cantidad);
  const ocupado=guardando||cargando||bloqueado;
  function volver(){fallo('');actualizar(v=>v+1);seleccionar('');justificar('');}

  async function operar(e:FormEvent,original?:Pago){
    e.preventDefault();
    if (!id || ocupado || enviando.current || !cuenta) return;
    if (!original && (!total || !desde || repetido || !aprobado)) return;
    if (original && motivo.trim().length<5) {fallo('Escribí un motivo de al menos 5 caracteres.');return;}
    const pregunta=original
      ? '¿Anular el recibo '+original.recibo+' de '+original.titular+' y registrar un egreso de '+pesos(original.importe)+' hoy?'
      : '¿Registrar '+pesos(total)+' de '+titular+' por '+periodo(desde,cantidad)+'?\n'+medio+' · Caja del '+fechaCorta(fecha);
    if(!window.confirm(pregunta)) return;
    const datos=original ? {p_socio:id,p_anular:original.id,p_motivo:motivo.trim()}
      : {p_socio:id,p_fecha:fecha,p_desde:desde+'-01',p_meses:cantidad,p_unitario:monto.replace(',','.'),
        p_medio:medio,p_referencia:ref.trim()};
    const firma=JSON.stringify(datos);
    if(intento.current.firma!==firma) intento.current={firma,id:crypto.randomUUID()};
    enviando.current=true;guardar(true);fallo('');informar('');
    try{
      const {data,error}=await supabase.rpc(original?'anular_cuotas':'cobrar_cuotas',{p_id:intento.current.id,...datos});
      if(error||!data){
        fallo(error?.code==='P0001'?error.message:'No se pudo confirmar. Actualizá el historial antes de volver a intentarlo.');
        return;
      }
      informar(original?'Recibo '+data+' anulado. Se registró el egreso en caja.':'Recibo '+data+' registrado en caja por '+pesos(total)+'.');
      intento.current={firma:'',id:''};importe('');referencia('');meses(1);dia(hoyArg());volver();
    } finally {guardar(false);enviando.current=false;}
  }
  const hoy=hoyArg();
  return <section id={id?'cuotas':undefined} className={id?'club-panel min-w-0':'mt-3 min-w-0'}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3>{id?'Cuotas y recibos':'Historial de cuotas'}</h3>
      <button type="button" disabled={ocupado} onClick={volver}>Actualizar historial</button>
    </div>
    {aviso && <p role="status" className="rounded-lg bg-emerald-900/50 p-3">{aviso}</p>}
    {error && <p role="alert" className="rounded-lg bg-rose-950/80 p-3">{error}</p>}
    {cargando?<p>Consultando cuotas…</p>:cuenta && <>
      {cuenta.inicio && cuenta.pendiente ? <p>
        {cuenta.cuota_al_dia==='si'?'Al día':'Cuota pendiente'} · Primer mes sin cubrir <strong>{periodo(cuenta.pendiente,1)}</strong>
        <br/>Control desde {periodo(cuenta.inicio,1)}. Vencimiento el día 15 de cada mes.</p>
        :id && <p>Estado inicial de la ficha. El primer cobro inicia el control mensual. Revisá el primer mes pendiente antes de confirmar.</p>}
      {id && aprobado && !anulando && <details open={!cuenta.pagos.length} className="my-4 rounded-xl border border-sky-300/25 p-4">
        <summary className="cursor-pointer font-bold text-sky-200">Registrar pago de {titular}</summary>
        <form onSubmit={e=>operar(e)}>
          <fieldset disabled={ocupado} className="club-form min-w-0">
            <label>Fecha de cobro<input type="date" required max={hoy} value={fecha} onChange={e=>dia(e.target.value)}/></label>
            <label>Primer mes a cubrir<input type="month" required min="1900-01" max={mesMas(hoy.slice(0,7),12)} value={desde} onChange={e=>mes(e.target.value)}/></label>
            <label>Meses consecutivos<select value={cantidad} onChange={e=>meses(Number(e.target.value))}>
              {Array.from({length:12},(_,i)=><option key={i}>{i+1}</option>)}
            </select></label>
            <label>Importe mensual en pesos<input inputMode="decimal" placeholder="0,00" required value={monto} onChange={e=>importe(e.target.value)}/></label>
            <label>Medio de pago<select value={medio} onChange={e=>metodo(e.target.value)}>
              {['Efectivo','Transferencia','Tarjeta','Otro'].map(m=><option key={m}>{m}</option>)}
            </select></label>
            <label>Referencia interna (opcional)<input maxLength={80} value={ref} onChange={e=>referencia(e.target.value)} placeholder="N.º de operación"/></label>
          </fieldset>
          <p>Período · {periodo(desde,cantidad)} · {cantidad} × {pesos(total/cantidad)}</p>
          <strong className="text-xl">Total a ingresar {pesos(total)}</strong>
          {monto && !total ? <p role="alert">Ingresá un importe positivo con hasta dos decimales.</p>:null}
          {repetido && <p role="alert">El mes {periodo(repetido,1)} ya figura pago. Revisá los recibos.</p>}
          {cuenta.pendiente && desde>cuenta.pendiente.slice(0,7) && <p>Este adelanto deja sin cubrir {periodo(cuenta.pendiente,1)}.</p>}
          <p>Confirmá solo si ya recibiste el dinero. La caja se actualiza automáticamente.</p>
          <div className="club-actions"><button disabled={ocupado || !total || !desde || !!repetido}>Confirmar cobro</button></div>
        </form>
      </details>}
      {id && !aprobado && <p>Para registrar cobros primero aprobá la ficha.</p>}
      {cuenta.pagos.length===0 && <p>Todavía no hay recibos digitales.</p>}
      {cuenta.pagos.map(p=><article key={p.id} className="border-t border-sky-200/20 py-4 text-sm">
        <Comprobante p={p}/>
        {id && !p.anulado && (anulando===p.id ?
          <form onSubmit={e=>operar(e,p)} className="mt-3 rounded-xl bg-rose-950/40 p-4">
            <p>El recibo original queda registrado. Se liberan todos sus meses y se agrega un egreso hoy. Para corregirlo, después cargá el pago correcto.</p>
            <label>Motivo de la anulación<input className="mt-2 w-full" value={motivo} onChange={e=>justificar(e.target.value)} minLength={5} maxLength={180} required/></label>
            <div className="club-actions"><button disabled={ocupado}>Confirmar anulación</button>
            <button type="button" disabled={ocupado} onClick={()=>{seleccionar('');justificar('');}}>Cancelar</button></div>
          </form> : <button className="ml-4" disabled={ocupado || !!anulando} onClick={()=>{seleccionar(p.id);informar('');fallo('');}}>Anular recibo</button>)}
      </article>)}
    </>}
  </section>;
}
