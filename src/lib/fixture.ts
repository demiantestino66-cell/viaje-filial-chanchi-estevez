import { supabase } from '@/lib/supabase';

export const TEMPORADA_FIXTURE = 2027;
export const PAGINA_FIXTURE = 12;
export const ZONA_HORARIA_FIXTURE = 'America/Argentina/Buenos_Aires';
export const ESTADOS_PARTIDO = {
  programado: 'Programado', en_vivo: 'En vivo', finalizado: 'Finalizado', postergado: 'Postergado',
} as const;

export type EquipoFixture = {
  nombre: string;
  nombre_corto: string;
  sigla: string;
  escudo_url: string | null;
  es_racing: boolean;
};

export type CompetenciaFixture = { id: string; nombre: string };
export type FiltroFixture = 'todos' | 'proximos' | 'jugados';
export type PartidoFixture = {
  id: string;
  instancia: string;
  fecha_hora: string;
  estado: keyof typeof ESTADOS_PARTIDO;
  local: EquipoFixture;
  visitante: EquipoFixture;
  goles_local: number | null;
  goles_visitante: number | null;
  estadio: string | null;
  transmision: string | null;
  nota_filial: string | null;
};

export type ProximoPartidoFixture = PartidoFixture & { competencia: { nombre: string } };

export type FilaPosicion = {
  id: string;
  equipo_id: string;
  zona: string;
  equipo: EquipoFixture;
  posicion: number;
  puntos: number;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  gf: number;
  gc: number;
  dif: number;
};

const camposEquipo = 'nombre,nombre_corto,sigla,escudo_url,es_racing';
const camposPartido = `id,instancia,fecha_hora,estado,goles_local,goles_visitante,estadio,transmision,nota_filial,
  local:equipos!partidos_local_id_fkey(${camposEquipo}),visitante:equipos!partidos_visitante_id_fkey(${camposEquipo})`;

export async function leerCompetencias(signal: AbortSignal) {
  const { data, error } = await supabase.from('competencias').select('id,nombre')
    .eq('temporada', TEMPORADA_FIXTURE).eq('activa', true)
    .order('orden').order('nombre').abortSignal(signal)
    .overrideTypes<CompetenciaFixture[], { merge: false }>();
  if (error) throw error;
  return data;
}

export async function leerProximoPartido(signal: AbortSignal) {
  const { data: racing, error } = await supabase.from('equipos').select('id')
    .eq('es_racing', true).abortSignal(signal).maybeSingle();
  if (error) throw error;
  if (!racing) return null;

  const ahora = new Date().toISOString();
  const partidosDeRacing = () => supabase.from('partidos')
    .select(`${camposPartido},competencia:competencias!inner(nombre)`)
    .eq('competencia.activa', true).eq('competencia.temporada', TEMPORADA_FIXTURE)
    .or(`local_id.eq.${racing.id},visitante_id.eq.${racing.id}`)
    .abortSignal(signal);

  const [enVivo, programado] = await Promise.all([
    partidosDeRacing().eq('estado', 'en_vivo').lte('fecha_hora', ahora)
      .order('fecha_hora', { ascending: false }).order('id').limit(1)
      .overrideTypes<ProximoPartidoFixture[], { merge: false }>(),
    partidosDeRacing().eq('estado', 'programado').gte('fecha_hora', ahora)
      .order('fecha_hora').order('id').limit(1)
      .overrideTypes<ProximoPartidoFixture[], { merge: false }>(),
  ]);
  if (enVivo.error) throw enVivo.error;
  if (enVivo.data[0]) return enVivo.data[0];
  if (programado.error) throw programado.error;
  return programado.data[0] ?? null;
}

export async function leerPartidos(competencia: string, filtro: FiltroFixture, pagina: number, signal: AbortSignal) {
  const consulta = supabase.from('partidos').select(camposPartido).eq('competencia_id', competencia);
  if (filtro === 'proximos') consulta.eq('estado', 'programado').gte('fecha_hora', new Date().toISOString());
  if (filtro === 'jugados') consulta.eq('estado', 'finalizado');

  const inicio = pagina * PAGINA_FIXTURE;
  const { data, error } = await consulta.order('fecha_hora', { ascending: filtro !== 'jugados' }).order('id')
    .range(inicio, inicio + PAGINA_FIXTURE).abortSignal(signal)
    .overrideTypes<PartidoFixture[], { merge: false }>();
  if (error) throw error;
  return { partidos: data.slice(0, PAGINA_FIXTURE), hayMas: data.length > PAGINA_FIXTURE };
}

export async function leerPosiciones(competencia: string, signal: AbortSignal) {
  const filas: FilaPosicion[] = [];
  const cantidad = 200;
  for (let inicio = 0; ; inicio += cantidad) {
    const { data, error } = await supabase.from('posiciones')
      .select(`id,equipo_id,zona,posicion,puntos,pj,pg,pe,pp,gf,gc,dif,equipo:equipos(${camposEquipo})`)
      .eq('competencia_id', competencia).order('zona').order('posicion').order('id')
      .range(inicio, inicio + cantidad - 1).abortSignal(signal)
      .overrideTypes<FilaPosicion[], { merge: false }>();
    if (error) throw error;
    filas.push(...data);
    if (data.length < cantidad) return filas;
  }
}
