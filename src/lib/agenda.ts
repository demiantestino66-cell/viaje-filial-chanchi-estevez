export type Novedad = {
  id: string;
  titulo: string;
  archivo: string;
  desde: string;
  hasta: string;
  activa: boolean;
  tema: 'viajes' | 'novedades';
  es_evento: boolean;
  descripcion: string | null;
  fecha_actividad: string | null;
  lugar: string | null;
};

export type Registro = Novedad & { eliminando: boolean; revision: number };
export const campos = 'id,titulo,archivo,desde,hasta,activa,tema,es_evento,descripcion,fecha_actividad,lugar';
export const tipos = { novedades: 'Novedad', viajes: 'Viaje', eventos: 'Evento' } as const;
export type Tipo = keyof typeof tipos;

export function tipoDe(n: Novedad): Tipo {
  return n.es_evento ? 'eventos' : n.tema;
}

export function estado(n: Registro, ahora: number) {
  if (n.eliminando) return 'Baja pendiente';
  if (!n.activa) return 'Pausada';
  if (Date.parse(n.hasta) <= ahora) return 'Vencida';
  return Date.parse(n.desde) > ahora ? 'Programada' : 'Publicada';
}

const formato = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  timeZone: 'America/Argentina/Buenos_Aires', hourCycle: 'h23',
});

export function fechaAR(fecha: string) {
  return formato.format(new Date(fecha)) + ' h';
}

export function horaArgentina(fecha: number) {
  return new Date(fecha - 3 * 3600000).toISOString().slice(0, 16);
}

export function datosPublicacion(datos: FormData) {
  const texto = (nombre: string) => String(datos.get(nombre) ?? '').trim();
  const fecha = (nombre: string) => Date.parse(texto(nombre) + '-03:00');
  const tipo = texto('tipo');
  const titulo = texto('titulo');
  const inicio = fecha('desde');
  const fin = fecha('hasta');
  const actividad = fecha('fecha_actividad');
  if (!titulo || titulo.length > 140 || !Object.hasOwn(tipos, tipo)) throw new Error('Revisá el título y el tipo de publicación.');
  if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin <= inicio)
    throw new Error('El retiro del aviso debe ser posterior al inicio de la publicación.');
  if (tipo !== 'novedades' && (!Number.isFinite(actividad) || actividad < inicio))
    throw new Error('Indicá una fecha de actividad igual o posterior al inicio de la publicación.');
  return {
    titulo, descripcion: texto('descripcion') || null, lugar: texto('lugar') || null,
    tema: tipo === 'viajes' ? 'viajes' : 'novedades', es_evento: tipo === 'eventos',
    fecha_actividad: tipo === 'novedades' ? null : new Date(actividad).toISOString(),
    desde: new Date(inicio).toISOString(), hasta: new Date(fin).toISOString(),
  } as const;
}
