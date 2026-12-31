'use client';

import Link from 'next/link';
import { useRef, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export default function Validar() {
  const campo = useRef<HTMLInputElement>(null);
  const [resultado,setResultado] = useState('');
  const [ok,setOk] = useState(false);
  const [ocupado,setOcupado] = useState(false);
  useEffect(() => {if(campo.current) campo.current.value = location.hash.slice(1);},[]);
  useEffect(() => {
    if (!resultado) return;
    function vencer() { setOk(false); setResultado(''); }
    const timer = window.setTimeout(vencer,60000);
    document.addEventListener('visibilitychange',vencer);
    window.addEventListener('offline',vencer);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange',vencer); window.removeEventListener('offline',vencer); };
  },[resultado]);
  async function comprobar() {
    setResultado(''); setOk(false); setOcupado(true);
    try {
      const {data,error} = await supabase.rpc('validar_carnet',{p_codigo:(campo.current?.value ?? '').trim().toUpperCase()});
      if(error) throw error;
      setOk(data?.habilitado === true);
      setResultado(data ? (data.habilitado ? 'Habilitado' : 'Sin beneficios') + ' · ' + data.titular + ' · DNI terminado en ' + data.terminacion + ' · Consulta ' + new Date().toLocaleTimeString('es-AR') : 'Código sin coincidencia.');
    } catch { setResultado('No pudimos verificar la vigencia. Reintentá con conexión antes de aplicar el descuento.'); }
    finally { setOcupado(false); }
  }
  return <main className="club-screen"><section className="club-panel"><p className="club-kicker">Filial Trelew · Comercios adheridos</p><h1>Verificar carnet</h1><p>Compará el titular y la terminación del DNI con el documento de quien presenta la credencial.</p>
    <form className="club-form" onSubmit={e=>{e.preventDefault();void comprobar();}}><label>Código del carnet<input required disabled={ocupado} pattern="[a-fA-F0-9]{16}" maxLength={16} ref={campo} onChange={()=>setResultado('')}/></label><button disabled={ocupado}>{ocupado?'Consultando…':'Consultar vigencia ahora'}</button></form>
    {resultado && <p role="status" className={ok?'club-ok':'club-warn'}>{resultado}</p>}
    <p>Esta consulta solo verifica la vigencia del carnet. Para registrar un descuento, usá el código temporal del socio. Si no tiene cuenta vinculada, consultá a la comisión.</p>
    <div className="club-actions"><Link href="/comercio">Acceso para comercios →</Link><Link href="/">Volver a la filial</Link></div></section></main>;
}
