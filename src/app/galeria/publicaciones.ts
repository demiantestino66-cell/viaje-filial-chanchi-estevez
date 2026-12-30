import type { SupabaseClient } from '@supabase/supabase-js';
import { secciones, type archivo } from './archivo';

// El panel y la portada de la web solo comparten la parte pública de la galería.
export async function publicaciones(db: SupabaseClient, signal: AbortSignal, limite?: number) {
  const query = db.from('galeria_filial').select('id,titulo,categoria,archivo,miniatura,duracion')
    .eq('activa',true).order('creado',{ascending:false}).order('id').abortSignal(signal);
  if (limite) query.limit(limite);
  const {data,error} = await query;
  if (error) throw error;
  const medios = db.storage.from('novedades-filial');
  const fotos:typeof archivo=[];
  for (const pieza of data) {
    const seccion = secciones.find(nombre=>nombre===pieza.categoria);
    if (!seccion) continue;
    const segundos=Math.ceil(pieza.duracion);
    fotos.push({
      id:pieza.id, titulo:pieza.titulo, seccion,
      duracion:segundos ? Math.floor(segundos/60)+':'+String(segundos%60).padStart(2,'0') : undefined,
      src:medios.getPublicUrl(pieza.archivo).data.publicUrl,
      mini:medios.getPublicUrl(pieza.miniatura).data.publicUrl,
    });
  }
  return fotos;
}
