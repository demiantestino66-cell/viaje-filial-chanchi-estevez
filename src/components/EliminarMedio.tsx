'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { medios } from './Novedades';

type Elemento = { id:string; titulo:string; archivo:string; miniatura?:string; activa:boolean; eliminando?:boolean };

export default function EliminarMedio({item, ocupado, ejecutar}:{
  item:Elemento; ocupado:boolean; ejecutar:(fn:()=>Promise<void>)=>void;
}) {
  const [confirmar, preguntar] = useState(false);
  if (item.activa || item.archivo.startsWith('campania-')) return null;
  const galeria = Boolean(item.miniatura);

  async function borrar() {
    const tabla = galeria ? 'galeria_filial' : 'novedades_filial';
    // La restricción de la tabla impide reactivar el contenido durante una baja parcial.
    const {data,error} = await supabase.from(tabla).update({eliminando:true})
      .eq('id',item.id).eq('archivo',item.archivo).eq('activa',false)
      .select(galeria ? 'archivo,miniatura' : 'archivo').single<{archivo:string;miniatura?:string}>();
    if (error || !data) throw new Error('No se pudo iniciar la baja. Actualizá la lista antes de reintentar.');
    const rutas = data.miniatura ? [data.archivo,data.miniatura] : [data.archivo];
    const retiro = await medios.remove(rutas);
    if (retiro.error) throw new Error('Baja pendiente. Reintentá para terminar de eliminar los archivos.');
    const baja = await supabase.from(tabla).delete().eq('id',item.id).eq('eliminando',true).select('id').single();
    if (baja.error) throw new Error('Archivos retirados. Reintentá para terminar la baja del registro.');
  }

  return confirmar ? <div role="alert" className="w-full">
    <p>¿Eliminar «{item.titulo}» y {galeria ? 'el archivo con su miniatura' : 'su archivo'} de forma permanente? Esta acción no se puede deshacer.</p>
    <button disabled={ocupado} onClick={()=>preguntar(false)}>Cancelar</button>{' '}
    <button disabled={ocupado} onClick={()=>ejecutar(borrar)} style={{background:'#991b1b',color:'white'}}>Sí, eliminar para siempre</button>
  </div> : <button disabled={ocupado} onClick={()=>preguntar(true)}>
    {item.eliminando ? 'Reintentar eliminación' : 'Eliminar definitivamente'}
  </button>;
}
