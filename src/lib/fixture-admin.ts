import { TEMPORADA_FIXTURE, type PartidoFixture } from '@/lib/fixture';
import { fechaArgentinaParaGuardar, fechaArgentinaParaInput, leerEstado, leerLlave, leerMarcador, validarDia } from '@/lib/partidos-datos';
import type { PartidoPegado } from '@/lib/partidos-pegado';
import { enteroFixture, type EquipoPosicion, type PosicionPegada } from '@/lib/posiciones-pegado';
import { supabase } from '@/lib/supabase';

export type CompetenciaAdmin = { id: string; nombre: string; tipo: 'liga' | 'copa'; activa: boolean; orden: number };
export type EquipoAdmin = EquipoPosicion & { es_racing: boolean };
export type PartidoAdmin = Omit<PartidoFixture, 'local' | 'visitante'> & {
  competencia_id: string; local_id: string; visitante_id: string; revision: number;
};

const camposCompetencia = 'id,nombre,tipo,activa,orden';
const camposPartido = 'id,competencia_id,instancia,fecha_hora,fecha_estimada,llave,tramo,local_id,visitante_id,goles_local,goles_visitante,estado,estadio,transmision,nota_filial,revision';
const tamanoPagina = 20;

export const textoFormulario = (formulario: FormData, campo: string) => String(formulario.get(campo) ?? '').trim();

export async function leerCompetenciasAdmin(signal: AbortSignal) {
  const { data, error } = await supabase.from('competencias').select(camposCompetencia)
    .eq('temporada', TEMPORADA_FIXTURE).order('orden').order('nombre').abortSignal(signal)
    .overrideTypes<CompetenciaAdmin[], { merge: false }>();
  if (error) throw new Error(error.message);
  return data;
}

export async function leerEquiposAdmin(signal: AbortSignal) {
  const equipos: EquipoAdmin[] = [];
  const lote = 200;
  for (let inicio = 0; ; inicio += lote) {
    const { data, error } = await supabase.from('equipos').select('id,nombre,nombre_corto,sigla,es_racing')
      .order('es_racing', { ascending: false }).order('nombre').order('id').range(inicio, inicio + lote - 1)
      .abortSignal(signal).overrideTypes<EquipoAdmin[], { merge: false }>();
    if (error) throw new Error(error.message);
    equipos.push(...data);
    if (data.length < lote) return equipos;
  }
}

export async function crearCompetencia(formulario: FormData) {
  const nombre = textoFormulario(formulario, 'nombre');
  const tipo = textoFormulario(formulario, 'tipo');
  const orden = enteroFixture(textoFormulario(formulario, 'orden'), 1, 'El orden');
  if (!nombre || (tipo !== 'liga' && tipo !== 'copa')) throw new Error('Completá el nombre y el tipo de competencia.');

  const { data, error } = await supabase.from('competencias').insert({
    nombre, tipo, orden, activa: formulario.has('activa'), temporada: TEMPORADA_FIXTURE,
  }).select(camposCompetencia).single().overrideTypes<CompetenciaAdmin, { merge: false }>();
  if (error?.code === '23505') throw new Error('Ya existe una competencia 2027 con ese nombre.');
  if (error) throw new Error(error.message);
  return data;
}

export async function cambiarCompetenciaActiva(id: string, activa: boolean) {
  const { data, error } = await supabase.from('competencias').update({ activa }).eq('id', id)
    .eq('temporada', TEMPORADA_FIXTURE).select(camposCompetencia).single()
    .overrideTypes<CompetenciaAdmin, { merge: false }>();
  if (error) throw new Error(error.message);
  return data;
}

export async function leerPartidosAdmin(competencia: string, estado: PartidoAdmin['estado'] | '', pagina: number, signal: AbortSignal) {
  const consulta = supabase.from('partidos').select(camposPartido).eq('competencia_id', competencia);
  if (estado) consulta.eq('estado', estado);
  const inicio = pagina * tamanoPagina;
  const orden = { ascending: estado !== 'finalizado', nullsFirst: false };
  const { data, error } = await consulta.order('dia_fixture', orden).order('fecha_hora', orden)
    .order('orden_instancia', { nullsFirst: false }).order('instancia').order('id')
    .range(inicio, inicio + tamanoPagina).abortSignal(signal).overrideTypes<PartidoAdmin[], { merge: false }>();
  if (error) throw new Error(error.message);
  return { partidos: data.slice(0, tamanoPagina), hayMas: data.length > tamanoPagina };
}

export async function guardarPartido(formulario: FormData, competencia: string, id: string, anterior?: PartidoAdmin) {
  const texto = (campo: string) => textoFormulario(formulario, campo);
  const local_id = texto('local');
  const visitante_id = texto('visitante');
  const instancia = texto('instancia');
  if (!local_id || !visitante_id || !instancia) throw new Error('Completá los equipos y la instancia.');
  if (local_id === visitante_id) throw new Error('Local y visitante deben ser equipos distintos.');
  const fecha = texto('fecha');
  const estimada = texto('fecha_estimada');
  if (fecha && estimada) throw new Error('Completá la fecha y hora confirmadas o el día estimado.');
  const [dia, hora] = fecha.split('T');
  const datos = {
    local_id, visitante_id, instancia,
    ...leerMarcador(leerEstado(texto('estado')), texto('goles_local'), texto('goles_visitante')),
    ...leerLlave(texto('llave'), texto('tramo')),
    fecha_hora: anterior?.fecha_hora && fechaArgentinaParaInput(anterior.fecha_hora) === fecha ? anterior.fecha_hora
      : fecha ? fechaArgentinaParaGuardar(dia, hora ?? '') : null,
    fecha_estimada: estimada ? validarDia(estimada) : null,
    estadio: texto('estadio') || null, transmision: texto('transmision') || null, nota_filial: texto('nota_filial') || null,
  };
  const consulta = anterior
    ? supabase.from('partidos').update(datos).eq('id', id).eq('competencia_id', competencia).eq('revision', anterior.revision)
    : supabase.from('partidos').upsert({ id, competencia_id: competencia, ...datos }, { onConflict: 'id', ignoreDuplicates: true });
  const { data, error } = await consulta.select('id').maybeSingle();
  if (error) throw new Error(error.message);
  if (!data && anterior) throw new Error('El partido cambió mientras lo editabas. Actualizá la lista y abrilo de nuevo.');
  if (!data && !anterior) {
    const previo = await supabase.from('partidos').select('id').eq('id', id).eq('competencia_id', competencia).maybeSingle();
    if (!previo.data) throw new Error('No pudimos comprobar si el partido se guardó. Actualizá la lista antes de reintentar.');
  }
}

export async function guardarMarcador(formulario: FormData, partido: PartidoAdmin) {
  const texto = (campo: string) => textoFormulario(formulario, campo);
  const datos = leerMarcador(leerEstado(texto('estado')), texto('goles_local'), texto('goles_visitante'));
  const { data, error } = await supabase.from('partidos').update(datos)
    .eq('id', partido.id).eq('competencia_id', partido.competencia_id).eq('revision', partido.revision)
    .select('id').maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('El partido cambió. Actualizá la lista antes de guardar el marcador.');
}

export async function importarPartidos(competencia: string, partidos: PartidoPegado[]) {
  const { data, error } = await supabase.rpc('importar_partidos_fixture', {
    p_competencia: competencia, p_partidos: partidos.map(({ datos }) => datos),
  });
  if (error) throw new Error(error.message);
  const respuesta: unknown = data;
  if (!respuesta || typeof respuesta !== 'object' || !('insertados' in respuesta) || !('omitidos' in respuesta)
    || typeof respuesta.insertados !== 'number' || typeof respuesta.omitidos !== 'number') {
    throw new Error('Supabase no devolvió el resultado de la importación.');
  }
  return { insertados: respuesta.insertados, omitidos: respuesta.omitidos };
}

export async function guardarPosiciones(competencia_id: string, zona: string, posiciones: PosicionPegada[]) {
  const filas = posiciones.map(({ equipo_id, posicion, puntos, pj, pg, pe, pp, gf, gc }) => (
    { competencia_id, zona, equipo_id, posicion, puntos, pj, pg, pe, pp, gf, gc }
  ));
  const { error } = await supabase.from('posiciones').upsert(filas, { onConflict: 'competencia_id,zona,equipo_id' });
  if (error) throw new Error(error.message);
}
