'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const campos = { comercio: 'Comercio o servicio', provincia: 'Provincia', localidad: 'Localidad', detalle: 'Promoción, dirección y condiciones' };
type Datos = Record<keyof typeof campos, string>;
type Convenio = Datos & { id: string; activo: boolean };
const vacio: Datos = { comercio: '', provincia: '', localidad: '', detalle: '' };

export default function Beneficios({ administrar = false }: { administrar?: boolean }) {
  const [lista,setLista] = useState<Convenio[]>([]);
  const [filtro,setFiltro] = useState('');
  const [datos,setDatos] = useState(vacio);
  const [id,setId] = useState('');
  const [error,setError] = useState('');
  const [cargando,setCargando] = useState(true);
  const [guardando,setGuardando] = useState(false);
  const cargar = useCallback(async () => {
    let consulta = supabase.from('beneficios_filial').select('id,comercio,provincia,localidad,detalle,activo').order('provincia').order('comercio');
    if (!administrar) consulta = consulta.eq('activo',true);
    const { data,error } = await consulta;
    setError(error ? 'No se pudieron cargar los convenios.' : '');
    setLista(data ?? []);
    setCargando(false);
  },[administrar]);
  useEffect(() => { const consultaInicial = window.setTimeout(cargar, 0); return () => clearTimeout(consultaInicial); },[cargar]);
  async function guardar(cambio?: Convenio) {
    setGuardando(true);
    try {
      const tabla = supabase.from('beneficios_filial');
      const consulta = cambio ? tabla.update({activo: !cambio.activo}).eq('id',cambio.id) :
        id ? tabla.update(datos).eq('id',id) : tabla.insert(datos);
      const { error } = await consulta.select('id').single();
      if (error) { setError('No se pudo guardar el convenio. Revisá los datos y tu acceso.'); return; }
      setId(''); setDatos(vacio); await cargar();
    } finally { setGuardando(false); }
  }
  const visibles = lista.filter(item => !filtro || item.provincia === filtro);
  return <section id="beneficios" className="club-panel">
    <p className="club-kicker">Red de la filial</p><h2>Beneficios por provincia</h2>
    <p>Presentá tu carnet y DNI en el comercio. El descuento requiere aprobación y cuota al día.</p>
    {administrar && <form className="club-form" onSubmit={e => { e.preventDefault(); void guardar(); }}>
      {Object.entries(campos).map(([key,label]) => <label key={key}>{label}<input required maxLength={({comercio:120,provincia:80,localidad:100,detalle:600})[key as keyof Datos]} value={datos[key as keyof Datos]} onChange={e => setDatos({...datos,[key]:e.target.value})}/></label>)}
      <button disabled={guardando}>{id ? 'Guardar cambios' : 'Publicar convenio'}</button>
      {id && <button type="button" onClick={() => {setId('');setDatos(vacio);}}>Cancelar edición</button>}
    </form>}
    <div className="club-actions"><label>Provincia <select value={filtro} onChange={e=>setFiltro(e.target.value)}><option value="">Todas</option>{[...new Set(lista.map(i=>i.provincia))].map(p=><option key={p}>{p}</option>)}</select></label><a href="/validar">Validar un carnet</a></div>
    {error && <p role="alert">{error} <button onClick={cargar}>Reintentar</button></p>}
    {cargando ? <p>Cargando convenios…</p> : !error && !visibles.length && <p>Todavía no hay convenios publicados para esta selección.</p>}
    <div className="club-grid">{visibles.map(i=><article key={i.id}><small>{i.localidad} · {i.provincia}</small><h3>{i.comercio}</h3><p>{i.detalle}</p>
      {administrar && <div className="club-actions"><strong>{i.activo?'Publicado':'Pausado'}</strong><button onClick={()=>{setId(i.id);setDatos({comercio:i.comercio,localidad:i.localidad,provincia:i.provincia,detalle:i.detalle});document.getElementById('beneficios')?.scrollIntoView();}}>Editar</button><button disabled={guardando} onClick={()=>guardar(i)}>{i.activo?'Pausar':'Publicar'}</button></div>}
    </article>)}</div>
  </section>;
}
