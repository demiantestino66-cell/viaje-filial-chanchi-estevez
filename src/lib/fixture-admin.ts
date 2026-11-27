import { ESTADOS_PARTIDO, TEMPORADA_FIXTURE, ZONA_HORARIA_FIXTURE, type PartidoFixture } from '@/lib/fixture';
import { enteroFixture, type EquipoPosicion, type PosicionPegada } from '@/lib/posiciones-pegado';
import { supabase } from '@/lib/supabase';

export type CompetenciaAdmin = { id: string; nombre: string; tipo: 'liga' | 'copa'; activa: boolean; orden: number };
export type EquipoAdmin = EquipoPosicion & { es_racing: boolean };
export type PartidoAdmin = Omit<PartidoFixture, 'local' | 'visitante'> & {
  competencia_id: string; local_id: string; visitante_id: string;
};

const camposCompetencia = 'id,nombre,tipo,activa,orden';
const camposPartido = 'id,competencia_id,instancia,fecha_hora,local_id,visitante_id,goles_local,goles_visitante,estado,estadio,transmision,nota_filial';
const tamanoPagina = 20;
const formatoFecha = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA_FIXTURE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export const textoFormulario = (formulario: FormData, campo: string) => String(formulario.get(campo) ?? '').trim();

export function fechaArgentinaParaInput(valor: string) {
  const partes = Object.fromEntries(formatoFecha.formatToParts(new Date(valor)).map(({ type, value }) => [type, value]));
  return `${partes.year}-${partes.month}-${partes.day}T${partes.hour}:${partes.minute}`;
}

function fechaArgentinaParaGuardar(valor: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) throw new Error('Ingresá una fecha y hora válidas.');
  const utc = Date.parse(`${valor}Z`);
  if (!Number.isFinite(utc)) throw new Error('Ingresá una fecha y hora válidas.');
  const desplazamiento = Date.parse(`${fechaArgentinaParaInput(new Date(utc).toISOString())}Z`) - utc;
  const fecha = new Date(utc - desplazamiento).toISOString();
  if (fechaArgentinaParaInput(fecha) !== valor) throw new Error('La fecha u hora es inválida en Argentina.');
  return fecha;
}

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
  const { data, error } = await consulta.order('fecha_hora', { ascending: estado !== 'finalizado' }).order('id')
    .range(inicio, inicio + tamanoPagina).abortSignal(signal).overrideTypes<PartidoAdmin[], { merge: false }>();
  if (error) throw new Error(error.message);
  return { partidos: data.slice(0, tamanoPagina), hayMas: data.length > tamanoPagina };
}

export async function guardarPartido(formulario: FormData, competencia: string, id: string, anterior?: PartidoAdmin) {
  const texto = (campo: string) => textoFormulario(formulario, campo);
  const local_id = texto('local');
  const visitante_id = texto('visitante');
  const instancia = texto('instancia');
  const estado = texto('estado');
  if (!local_id || !visitante_id || !instancia || !Object.hasOwn(ESTADOS_PARTIDO, estado)) {
    throw new Error('Completá los equipos, la fecha o instancia y el estado.');
  }
  if (local_id === visitante_id) throw new Error('Local y visitante deben ser equipos distintos.');

  const goles = (campo: string, etiqueta: string) => texto(campo) ? enteroFixture(texto(campo), 0, etiqueta) : null;
  const goles_local = goles('goles_local', 'Goles local');
  const goles_visitante = goles('goles_visitante', 'Goles visitante');
  if ((goles_local === null) !== (goles_visitante === null) || (estado === 'finalizado' && goles_local === null)) {
    throw new Error('Ingresá los dos goles del resultado, incluso si fue 0–0.');
  }

  const fecha = texto('fecha');
  const datos = {
    local_id, visitante_id, instancia, estado, goles_local, goles_visitante,
    fecha_hora: anterior && fechaArgentinaParaInput(anterior.fecha_hora) === fecha ? anterior.fecha_hora : fechaArgentinaParaGuardar(fecha),
    estadio: texto('estadio') || null, transmision: texto('transmision') || null, nota_filial: texto('nota_filial') || null,
  };
  const consulta = anterior
    ? supabase.from('partidos').update(datos).eq('id', id).eq('competencia_id', competencia)
    : supabase.from('partidos').upsert({ id, competencia_id: competencia, ...datos }, { onConflict: 'id' });
  const { error } = await consulta.select('id').single();
  if (error) throw new Error(error.message);
}

export async function guardarPosiciones(competencia_id: string, zona: string, posiciones: PosicionPegada[]) {
  const filas = posiciones.map(({ equipo_id, posicion, puntos, pj, pg, pe, pp, gf, gc }) => (
    { competencia_id, zona, equipo_id, posicion, puntos, pj, pg, pe, pp, gf, gc }
  ));
  const { error } = await supabase.from('posiciones').upsert(filas, { onConflict: 'competencia_id,zona,equipo_id' });
  if (error) throw new Error(error.message);
}
