'use client';

import {useEffect, useState, useRef, type FormEvent} from 'react';
import {supabase} from '@/lib/supabase';
import {Operadores} from './AccesosComercio';
import {hoyArg, pesos, fechaCorta} from '@/lib/cuotas.mjs';

type Regla = {
  id:string; version:number; activo:boolean; tipo:string; valor:number; frecuencia:string;
  usos:number|null; por_compra:number|null; por_mes:number|null; cupo:number|null;
  presupuesto:number|null; desde:string; hasta:string; condiciones:string; responsable?:string; creado?:string;
};
export type Local = {
  id:string; nombre:string; beneficio:string; activo:boolean; vigente:boolean; hasta:string|null;
  regla:Regla|null; versiones?:Regla[]; saldo?:{usados:number; mensual:number; disponibles:number|null; saldo_mes:number|null};
};
export type Operacion = {
  id:string; nro:number; fecha:string; local:string; comercio:string; total:number; elegible:number;
  ahorro:number; nombre?:string; socio?:string; numero?:string; responsable?:string; propia?:boolean;
  canal?:string; ticket?:string; confirmado:string|null; anulado:string|null; pedido?:string;
  vence:string; motivo?:string; pidio?:string; reviso?:string; puede_revertir?:boolean;
  version:number; condiciones:string;
};
type Panel = {comercios:Local[]; movimientos:Operacion[]; apto?:boolean};
type Pase = {codigo:string; local:string; vence:string};
type Accion = (accion:string,datos:Record<string,unknown>)=>Promise<boolean>;
const hora=(iso:string)=>new Date(iso).toLocaleTimeString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const neto=(o:Operacion)=>pesos((Math.round(o.total*100)-Math.round(o.ahorro*100))/100);
const suma=(lista:Operacion[])=>pesos(lista.reduce((t,o)=>t+Math.round(o.ahorro*100),0)/100);
const valor=(r:Regla)=>r.tipo==='Pesos'?pesos(r.valor):r.valor+' %';

function Condiciones({r,admin=false}:{r:Regla;admin?:boolean}){
  return <div className="min-w-0 break-words text-sm">
    <strong className="text-base text-sky-200">{valor(r)} de descuento · {r.usos===null?'Usos ilimitados':r.usos+' '+(r.usos===1?'uso':'usos')+' por '+r.frecuencia.toLowerCase()}</strong>
    <p>{fechaCorta(r.desde)} al {fechaCorta(r.hasta)}
      {r.por_compra && ' · Hasta '+pesos(r.por_compra)+' por compra'}
      {r.por_mes && ' · Hasta '+pesos(r.por_mes)+' por socio al mes'}</p>
    <p>{r.condiciones}</p>
    {admin && <p>Versión {r.version} · {r.activo?'Habilitada':'Pausada'} · {r.cupo?r.cupo+' canjes totales':'Sin cupo global'} · {r.presupuesto?pesos(r.presupuesto)+' de presupuesto':'Sin presupuesto máximo'}</p>}
  </div>;
}

function Reglas({local,accion}:{local:Local;accion:Accion}){
  const r=local.regla;
  const [frecuencia,fijar]=useState(r?.frecuencia??'Mes');
  const [tipo,modo]=useState(r?.tipo??'Porcentaje');
  const [nueva,reinicio]=useState(false);
  async function guardar(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    if(String(f.get('desde'))>String(f.get('hasta'))){window.alert('Revisá las fechas del convenio.');return;}
    const mensaje=nueva?'¿Iniciar otra campaña con contadores en cero? Se conserva el historial anterior.':
      '¿Guardar las condiciones para '+local.nombre+'? Los usos anteriores se conservan.';
    if(!window.confirm(mensaje))return;
    await accion('guardar',{...Object.fromEntries(f),activo:f.has('activo'),nueva,version:r?.version??0,comercio:local.id});
  }
  return <>
    <p>Descripción del catálogo · {local.beneficio}</p>
    <p>El comercio debe estar activo y vigente. Mantené la descripción pública y las condiciones del convenio actualizadas.</p>
    <form onSubmit={guardar}>
      <div className="club-form">
        <label>Descuento<select name="tipo" value={tipo} onChange={e=>modo(e.target.value)}><option>Porcentaje</option><option>Pesos</option></select></label>
        <label>{tipo==='Pesos'?'Monto fijo en pesos':'Porcentaje (%)'}<input name="valor" type="number" required min="0.01" max={tipo==='Pesos'?9999999999.99:100} step="0.01" defaultValue={r?.valor}/></label>
        <label>Desde<input type="date" name="desde" required defaultValue={r?.desde??hoyArg()}/></label>
        <label>Hasta inclusive<input type="date" name="hasta" required defaultValue={r?.hasta??local.hasta??''}/></label>
        <label>Límite por socio<select name="frecuencia" value={frecuencia} onChange={e=>fijar(e.target.value)}>
          {['Día','Semana','Mes','Campaña','Sin límite'].map(f=><option key={f}>{f}</option>)}
        </select></label>
        {frecuencia!=='Sin límite' && <label>Usos por período<input name="usos" type="number" min="1" max="999999" required defaultValue={r?.usos??1}/></label>}
      </div>
      <p>Para un único uso, elegí Campaña y 1. La semana comienza el lunes. Dejá en blanco los topes opcionales que no correspondan.</p>
      <div className="club-form">
        <label>Tope por compra ($)<input name="por_compra" type="number" step="0.01" min="0.01" defaultValue={r?.por_compra??''}/></label>
        <label>Tope mensual por socio ($)<input name="por_mes" type="number" step="0.01" min="0.01" defaultValue={r?.por_mes??''}/></label>
        <label>Canjes totales de campaña<input name="cupo" type="number" min="1" max="2147483647" defaultValue={r?.cupo??''}/></label>
        <label>Presupuesto de campaña ($)<input name="presupuesto" type="number" step="0.01" min="0.01" defaultValue={r?.presupuesto??''}/></label>
      </div>
      <label>Condiciones y exclusiones<textarea name="condiciones" className="my-2 block w-full rounded-xl border border-sky-300/40 bg-slate-950 p-3" placeholder="Productos incluidos, sucursal, días y medios de pago" rows={3} maxLength={600} required defaultValue={r?.condiciones}/></label>
      <label className="block py-2"><input type="checkbox" name="activo" defaultChecked={r?.activo}/> Habilitar canjes</label>
      {r && (!r.activo || r.hasta<hoyArg()) && <label className="block py-2"><input type="checkbox" checked={nueva} onChange={e=>reinicio(e.target.checked)}/> Iniciar otra campaña y reiniciar los límites</label>}
      <div className="club-actions"><button>Guardar reglas</button></div>
    </form>
    {!!local.versiones?.length && <details><summary className="cursor-pointer">Historial de reglas ({local.versiones.length})</summary>
      {local.versiones.map(v=><div key={v.id} className="my-3 border-t border-sky-100/20 py-3">
        <p>{v.responsable} · {v.creado && new Date(v.creado).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires'})}</p>
        <Condiciones r={v} admin/>
      </div>)}</details>}
  </>;
}

export function Compra({local,accion,operador=false}:{local:Pick<Local,'id'|'vigente'|'regla'>;accion:Accion;operador?:boolean}){
  const r=local.regla;
  if(!r || !local.vigente)return <p>Para usar el beneficio activá el comercio y configurá una regla vigente.</p>;
  async function reservar(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=e.currentTarget;
    const f=new FormData(form);
    const datos={comercio:local.id,regla:r?.id,id:crypto.randomUUID(),codigo:String(f.get('codigo')).trim(),
      total:f.get('total'),elegible:f.get('elegible')||f.get('total')};
    if(await accion('reservar',datos))form.reset();
  }
  return <><Condiciones r={r}/>
    {operador?<p>Pedí el código temporal de Mi cuenta → Mis beneficios y códigos. Si el socio solo tiene carnet, derivá la compra a la comisión antes de cobrar.</p>:
      <p>Con cuenta vinculada, pedí el código temporal de Mi cuenta. Sin cuenta, cotejá carnet y DNI en persona e ingresá el código del carnet.</p>}
    <form className="club-form" onSubmit={reservar}>
      <label>Código del socio<input name="codigo" autoComplete="off" required maxLength={16}
        pattern={operador?'[a-fA-F0-9]{12}':'[a-fA-F0-9]{12}([a-fA-F0-9]{4})?'}
        placeholder={operador?'12 caracteres':'12 o 16 caracteres'}/></label>
      <label>Total de compra ($)<input name="total" inputMode="decimal" required placeholder="0,00"/></label>
      <label>Subtotal incluido ($)<input name="elegible" inputMode="decimal" placeholder="Vacío si aplica al total"/></label>
      <button>Calcular y reservar</button>
    </form>
    <p>La reserva dura hasta cinco minutos y vence al terminar el día. El comercio cobra el neto. Confirmá con el ticket una vez cobrado.</p>
  </>;
}
export function Fila({o,admin,accion,operador=false}:{o:Operacion;admin:boolean;accion:Accion;operador?:boolean}){
  const pendiente=!o.confirmado;
  const estado=o.anulado?'Anulado':pendiente?'Reserva':o.pedido?'En revisión':'Confirmado';
  function enviar(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    if(!window.confirm(pendiente?'¿El comercio ya cobró '+neto(o)+' por esta venta?':'¿Solicitar la anulación completa del canje '+o.nro+'?'))return;
    void accion(pendiente?'confirmar':'solicitar',{id:o.id,...Object.fromEntries(f)});
  }
  return <article className="my-4 min-w-0 break-words rounded-xl border border-sky-200/25 bg-slate-950/40 p-4 text-sm">
    <small>{estado} · N.º {o.nro} · {fechaCorta(o.fecha)} · {hora(o.confirmado??o.vence)} {pendiente?'(vencimiento)':''}</small>
    <h3>{o.local}</h3>
    {operador && pendiente && <p>Verificá el titular · {o.nombre}</p>}
    {admin && <p>{o.nombre} {o.numero && '· Socio '+o.numero} · {o.canal} · {o.responsable}</p>}
    <p>Compra {pesos(o.total)} · Incluido {pesos(o.elegible)}</p>
    <strong className="text-base text-emerald-200">Descuento {pesos(o.ahorro)} · Neto {neto(o)}</strong>
    <details className="my-3"><summary className="cursor-pointer">Condiciones · Versión {o.version}</summary><p>{o.condiciones}</p></details>
    {operador && pendiente && <p>Aplicá el descuento en tu caja y cobrá el neto. Confirmá con el ticket antes del vencimiento.</p>}
    {(admin || operador) && <>
      {o.ticket && <p>Ticket · {o.ticket}</p>}
      {admin && o.pedido && <p>Solicitó {o.pidio} · {o.motivo} {o.anulado && '· Aprobó '+o.reviso}</p>}
      {pendiente && (o.propia ? <>
        <form className="club-form" onSubmit={enviar}>
          <label>Ticket o referencia única<input name="ticket" required maxLength={80} placeholder="Sucursal, caja y número"/></label>
          <button>Confirmar compra</button>
        </form>
        <button onClick={()=>{if(window.confirm('¿Liberar esta reserva sin registrar una compra?'))void accion('cancelar',{id:o.id});}}>Cancelar reserva</button>
      </>:<p>La confirmación corresponde a {o.responsable}.</p>)}
      {admin && !pendiente && !o.pedido && <details><summary className="cursor-pointer">Solicitar anulación</summary>
        <form className="club-form" onSubmit={enviar}>
          <label>Motivo<input required name="motivo" minLength={5} maxLength={180}/></label><button>Enviar a revisión</button>
        </form></details>}
      {admin && o.pedido && !o.anulado && (o.puede_revertir?<button onClick={()=>{
        if(window.confirm('¿Aprobar la anulación y restituir el cupo del período original?'))void accion('revertir',{id:o.id});
      }}>Aprobar anulación</button>:<p>Falta la aprobación del otro administrador.</p>)}
    </>}
  </article>;
}

function Historial({movimientos,admin,accion}:{movimientos:Operacion[];admin:boolean;accion:Accion}){
  const [mes,periodo]=useState('');
  const [texto,buscar]=useState('');
  const [persona,elegir]=useState(()=>admin && typeof window!=='undefined'?new URLSearchParams(window.location.search).get('socio')||'':'');
  const [local,filtrar]=useState('');
  const [limite,ampliar]=useState(20);
  const locales=new Map(movimientos.map(o=>[o.comercio,o.local]));
  const registros=movimientos.filter(o=>o.confirmado && (!mes || o.fecha.startsWith(mes)) && (!local||o.comercio===local));
  const socios=new Map(registros.map(o=>[o.socio,o.nombre+(o.numero?' · '+o.numero:'')]));
  const lista=registros.filter(o=>(!persona||o.socio===persona) &&
    [o.nombre,o.numero,o.local,o.ticket,o.nro,o.responsable].join(' ').toLowerCase().includes(texto.trim().toLowerCase()));
  const vigentes=lista.filter(o=>!o.anulado);
  const grupos=new Map<string,Operacion[]>();
  for(const o of vigentes){
    const k=admin?o.socio+'-'+o.comercio:o.comercio;
    const filas=grupos.get(k)??[];filas.push(o);grupos.set(k,filas);
  }
  return <>
    <h3>Historial de descuentos</h3>
    <div className="club-form">
      <label>Mes de compra<input type="month" value={mes} onChange={e=>{periodo(e.target.value);elegir('');}}/></label>
      <label>Comercio<select value={local} onChange={e=>{filtrar(e.target.value);elegir('');}}>
        <option value="">Todos</option>{Array.from(locales,([id,nombre])=><option key={id} value={id}>{nombre}</option>)}
      </select></label>
      {admin && <><label>Socio<select value={persona} onChange={e=>elegir(e.target.value)}>
        <option value="">Todos</option>{persona && !socios.has(persona) && <option value={persona}>Ficha sin canjes</option>}{Array.from(socios,([id,nombre])=><option key={id} value={id}>{nombre} · {id?.slice(-6)}</option>)}
      </select></label>
      <label>Buscar socio, operador, ticket o canje<input type="search" value={texto} onChange={e=>buscar(e.target.value)}/></label></>}
      <button onClick={()=>{periodo('');buscar('');elegir('');filtrar('');}}>Limpiar filtros</button>
    </div>
    <strong>{vigentes.length} {vigentes.length===1?'uso':'usos'} · Ahorro {suma(vigentes)} · Anulados {lista.length-vigentes.length}</strong>
    {grupos.size>0 && <details className="my-3"><summary className="cursor-pointer text-sky-200">Ver totales por {admin?'socio y comercio':'comercio'}</summary>
      {Array.from(grupos,([k,filas])=><p key={k}>{admin && (filas[0].nombre+' · ')}{filas[0].local} · {filas.length} {filas.length===1?'uso':'usos'} · {suma(filas)}</p>)}
    </details>}
    {lista.slice(0,limite).map(o=><Fila key={o.id} o={o} admin={admin} accion={accion}/>)}
    {lista.length>limite && <button onClick={()=>ampliar(limite+20)}>Ver más canjes</button>}
  </>;
}

export function MisBeneficios(){
  const [abierto,abrir]=useState(false);
  return <details className="my-5 rounded-xl border border-sky-300/25 p-4" onToggle={e=>abrir(e.currentTarget.open)}>
    <summary className="cursor-pointer font-bold text-sky-200">Mis beneficios y códigos</summary>
    {abierto && <PanelCanjes/>}
  </details>;
}

export function PanelCanjes({admin=false}:{admin?:boolean}){
  const [panel,cargar]=useState<Panel|null>(null);
  const [local,seleccionar]=useState(()=>admin && typeof window!=='undefined'?new URLSearchParams(window.location.search).get('comercio')||'':'');
  const [seccion,ir]=useState(admin?(typeof window!=='undefined' && new URLSearchParams(window.location.search).has('socio')?'Historial':'Reglas'):'Beneficios');
  const [mensaje,avisar]=useState('');
  const [error,fallo]=useState('');
  const [pase,mostrar]=useState<Pase|null>(null);
  const [ocupado,esperar]=useState(false);
  const [revision,actualizar]=useState(0);
  const bloqueo=useRef(false);
  useEffect(()=>{
    let activo=true;
    async function leer(){
      const {data,error}=await supabase.rpc('panel_canjes',{p_admin:admin});
      if(!activo)return;
      if(error||!data||!Array.isArray(data.comercios)){fallo('No se pudo consultar el registro. Actualizá antes de continuar.');cargar(null);}
      else cargar(data);
    }
    void leer();
    return ()=>{activo=false;};
  },[admin,revision]);
  useEffect(()=>{
    if(!pase)return;
    const ocultar=()=>mostrar(null);
    const id=setTimeout(ocultar,Math.max(0,Date.parse(pase.vence)-Date.now()));
    window.addEventListener('offline',ocultar);
    return ()=>{clearTimeout(id);window.removeEventListener('offline',ocultar);};
  },[pase]);
  useEffect(()=>{
    const pendientes=panel?.movimientos.filter(o=>!o.confirmado)??[];
    if(!pendientes.length)return;
    const id=setTimeout(()=>actualizar(v=>v+1),Math.max(5000,Math.min(...pendientes.map(o=>Date.parse(o.vence)))-Date.now()+500));
    return ()=>clearTimeout(id);
  },[panel]);

  const ejecutar:Accion=async(accion,datos)=>{
    if(bloqueo.current)return false;
    bloqueo.current=true;esperar(true);avisar('');fallo('');mostrar(null);
    try {
      const {data,error}=await supabase.rpc('operar_canje',{p_accion:accion,p_datos:datos});
      if(error||!data){
        fallo(error?.code==='P0001'?error.message:'No pudimos confirmar la operación. Actualizá el registro antes de reintentar.');
        return false;
      }
      if(data.codigo)mostrar(data);
      if(data.mensaje)avisar(data.mensaje);
      actualizar(v=>v+1);
      return true;
    }finally{bloqueo.current=false;esperar(false);}
  };
  const elegido=panel?.comercios.find(c=>c.id===local)??panel?.comercios[0];
  const reservas=panel?.movimientos.filter(o=>!o.confirmado)??[];
  const pedidos=panel?.movimientos.filter(o=>o.pedido && !o.anulado)??[];
  return <fieldset disabled={ocupado} className="min-w-0">
    <div className="club-actions">
      {(admin?['Reglas','Operadores','Registrar compra','Historial']:['Beneficios','Historial']).map(t=>
        <button key={t} aria-pressed={seccion===t} style={seccion===t?{}:{background:'#173a54',color:'#fff'}} onClick={()=>{ir(t);avisar('');fallo('');}}>{t}</button>)}
      <button onClick={()=>{actualizar(v=>v+1);avisar('');fallo('');mostrar(null);}}>Actualizar</button>
    </div>
    {mensaje && <p role="status" className="rounded-lg bg-emerald-900/50 p-3">{mensaje}</p>}
    {error && <p role="alert" className="rounded-lg bg-rose-950/80 p-3">{error}</p>}
    {ocupado && <p role="status">Procesando…</p>}
    {pase && <div className="rounded-xl border border-sky-300 p-4" role="status">
      <p>{pase.local} · Vence a las {hora(pase.vence)}</p>
      <strong className="break-all font-mono text-2xl tracking-wide text-sky-200">{pase.codigo}</strong>
      <p>Mostralo solo al operador del comercio elegido o a la comisión al pagar. Se usa una vez y se reemplaza al generar otro.</p>
      <button onClick={()=>mostrar(null)}>Ocultar código</button>
    </div>}
    {!panel && !error && <p>Cargando convenios…</p>}
    {panel && <>
      {admin && pedidos.length>0 && <details className="my-3 rounded-xl border border-amber-300/40 p-4">
        <summary className="cursor-pointer">Anulaciones pendientes de revisión · {pedidos.length}</summary>
        {pedidos.map(o=><Fila key={o.id} o={o} admin accion={ejecutar}/>)}
      </details>}
      {reservas.map(o=><Fila key={o.id} o={o} admin={admin} accion={ejecutar}/>)}
      {seccion==='Historial'?<Historial movimientos={panel.movimientos} admin={admin} accion={ejecutar}/>:
        !elegido?<p>{admin?'Primero agregá un comercio desde Comercios.':'Todavía no hay convenios digitales vigentes.'}</p>:<>
          <label className="my-4 grid gap-2">Elegí el comercio
            <select value={elegido.id} onChange={e=>{seleccionar(e.target.value);mostrar(null);avisar('');fallo('');}}>
              {panel.comercios.map(c=><option key={c.id} value={c.id}>{c.nombre}{c.vigente?'':' · Sin canjes activos'}</option>)}
            </select></label>
          {seccion==='Reglas'?<Reglas key={elegido.id+elegido.regla?.version} local={elegido} accion={ejecutar}/>:
           seccion==='Operadores'?<Operadores key={elegido.id+revision} id={elegido.id} nombre={elegido.nombre}/>:
           seccion==='Registrar compra'?<Compra key={elegido.id} local={elegido} accion={ejecutar}/>:
           elegido.regla && <>
             <Condiciones r={elegido.regla}/>
             {elegido.saldo && <p>Usos del período (incluye reservas) · {elegido.saldo.usados}
               {elegido.saldo.disponibles!=null && ' · Disponibles '+Math.max(0,elegido.saldo.disponibles)}
               {elegido.saldo.saldo_mes!=null && ' · Saldo mensual '+pesos(Math.max(0,elegido.saldo.saldo_mes))}</p>}
             {panel.apto?<div className="club-actions"><button onClick={()=>void ejecutar('codigo',{comercio:elegido.id})}>Generar código de un solo uso</button></div>
               :<p>Consultá con la comisión para regularizar tu cuota.</p>}
           </>}
        </>}
    </>}
  </fieldset>;
}
