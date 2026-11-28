import { enteroFixture, normalizarFixture } from './posiciones-pegado';

export const ZONA_HORARIA_FIXTURE = 'America/Argentina/Buenos_Aires';
export const ESTADOS_PARTIDO = {
  programado: 'Programado',
  en_vivo: 'En vivo',
  finalizado: 'Finalizado',
  postergado: 'Postergado',
} as const;
export type EstadoPartido = keyof typeof ESTADOS_PARTIDO;

export const TRAMOS_PARTIDO = { unico: 'Partido único', ida: 'Ida', vuelta: 'Vuelta' } as const;
export type TramoPartido = keyof typeof TRAMOS_PARTIDO;

const formatoFecha = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA_FIXTURE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function fechaArgentinaParaInput(valor: string) {
  const partes = Object.fromEntries(formatoFecha.formatToParts(new Date(valor)).map(({ type, value }) => [type, value]));
  return partes.year + '-' + partes.month + '-' + partes.day + 'T' + partes.hour + ':' + partes.minute;
}

export function validarDia(valor: string) {
  const regional = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(valor);
  const dia = regional ? [regional[3], regional[2].padStart(2, '0'), regional[1].padStart(2, '0')].join('-') : valor;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || Number(dia.slice(0, 4)) < 1900) throw new Error('Ingresá una fecha válida.');
  const utc = new Date(dia + 'T00:00:00Z');
  if (!Number.isFinite(utc.getTime()) || utc.toISOString().slice(0, 10) !== dia) throw new Error('Ingresá una fecha válida.');
  return dia;
}

export function fechaArgentinaParaGuardar(dia: string, hora: string) {
  const horaValida = /^(\d{1,2}):(\d{2})$/.exec(hora);
  if (!horaValida || Number(horaValida[1]) > 23 || Number(horaValida[2]) > 59) {
    throw new Error('Ingresá la hora en formato HH:MM.');
  }
  const valor = validarDia(dia) + 'T' + horaValida[1].padStart(2, '0') + ':' + horaValida[2];
  const utc = Date.parse(valor + 'Z');
  const desplazamiento = Date.parse(fechaArgentinaParaInput(new Date(utc).toISOString()) + 'Z') - utc;
  const fecha = new Date(utc - desplazamiento).toISOString();
  if (fechaArgentinaParaInput(fecha) !== valor) throw new Error('La fecha u hora es inválida en Argentina.');
  return fecha;
}

export function leerEstado(valor: string): EstadoPartido {
  const estado = normalizarFixture(valor).replaceAll(' ', '_');
  if (!Object.hasOwn(ESTADOS_PARTIDO, estado)) throw new Error('Elegí un estado válido.');
  return estado as EstadoPartido;
}

export function leerMarcador(estado: EstadoPartido, local: string, visitante: string) {
  const goles_local = local === '' ? null : enteroFixture(local, 0, 'Goles local');
  const goles_visitante = visitante === '' ? null : enteroFixture(visitante, 0, 'Goles visitante');
  if ((goles_local === null) !== (goles_visitante === null) || (estado === 'finalizado' && goles_local === null)) {
    throw new Error('Ingresá los dos goles del resultado, incluso si fue 0–0.');
  }
  return { goles_local, goles_visitante, estado };
}

export function leerLlave(nombre: string, valor: string) {
  const tramo = normalizarFixture(valor);
  if (nombre.length > 80) throw new Error('El nombre de la llave admite hasta 80 caracteres.');
  if (!nombre && tramo) throw new Error('Completá el nombre de la llave para indicar el tramo.');
  const normalizado = tramo === 'partido unico' ? 'unico' : tramo;
  if (normalizado && !Object.hasOwn(TRAMOS_PARTIDO, normalizado)) throw new Error('El tramo puede ser Ida, Vuelta o Partido único.');
  return { llave: nombre || null, tramo: normalizado ? normalizado as TramoPartido : null };
}
