import sorteo from './sorteo-2027.json';
import type { EquipoFixture, PartidoFixture } from './fixture';

// https://www.ligaprofesional.ar/notas/primera/2026/12/22/se-conocio-el-fixture-2027/
// Las fechas de la Liga indican el fin de semana de referencia.
const nombres: Record<string, string> = sorteo.equipos;

function equipo(sigla: string): EquipoFixture {
  const nombre = nombres[sigla];
  return { nombre, nombre_corto: nombre, sigla, es_racing: sigla === 'RAC', escudo_url: null };
}

function cruce(codigo: string, instancia: string, fecha: string | null): PartidoFixture {
  const [local, visitante] = codigo.split('-');
  return {
    id: codigo, instancia, local: equipo(local), visitante: equipo(visitante),
    fecha_hora: null, fecha_estimada: fecha, estado: 'programado',
    goles_local: null, goles_visitante: null, llave: null, tramo: null,
    estadio: null, transmision: null, nota_filial: null,
  };
}

function liga(fechas: string[][]) {
  return fechas.map(([dia, ...partidos], i) =>
    partidos.map(codigo => cruce(codigo, 'Fecha ' + (i + 1), dia)));
}

export const torneos = [
  { nombre: 'Apertura 2027', fechas: liga(sorteo.apertura) },
  { nombre: 'Clausura 2027', fechas: liga(sorteo.clausura) },
  { nombre: 'Copa Argentina 2027', fechas: [[cruce('RAC-CIP', '32avos de final', null)]] },
];

export function siguienteDelSorteo(hoy: string) {
  for (const torneo of torneos) {
    for (const fecha of torneo.fechas) {
      const partido = fecha.find(p => p.local.es_racing || p.visitante.es_racing);
      if (partido?.fecha_estimada && partido.fecha_estimada >= hoy) {
        return { ...partido, competencia: { nombre: torneo.nombre } };
      }
    }
  }
  return null;
}
