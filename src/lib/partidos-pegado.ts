import { fechaArgentinaParaGuardar, leerEstado, leerLlave, leerMarcador, validarDia } from './partidos-datos';
import { normalizarFixture, resolverEquipoFixture, separarLinea, type EquipoPosicion } from './posiciones-pegado';

export const LIMITE_PARTIDOS_PEGADOS = 600;
export const ENCABEZADO_PARTIDOS = 'Instancia\tFecha\tHora\tLocal\tVisitante\tLlave\tTramo\tEstado\tGoles local\tGoles visitante\tEstadio\tTransmisión\tNota filial';

const alias: Record<string, string> = {
  jornada: 'instancia', fase: 'instancia', ronda: 'instancia', dia: 'fecha', horario: 'hora', visita: 'visitante',
  vuelta: 'tramo', 'ida vuelta': 'tramo', 'goles visita': 'goles visitante', 'nota de la filial': 'nota filial',
};
const requeridas = ['instancia', 'local', 'visitante'];
const opcionales = ['fecha', 'hora', 'llave', 'tramo', 'estado', 'goles local', 'goles visitante', 'estadio', 'transmision', 'nota filial'];

function leerFila(campos: Record<string, string>, equipos: EquipoPosicion[], numero: number) {
  const leer = (columna: string) => campos[columna] ?? '';
  const instancia = leer('instancia');
  if (!instancia || instancia.length > 120) throw new Error('Ingresá una instancia de hasta 120 caracteres.');
  const local = resolverEquipoFixture(leer('local'), equipos, numero);
  const visitante = resolverEquipoFixture(leer('visitante'), equipos, numero);
  if (local.id === visitante.id) throw new Error('Local y visitante deben ser equipos distintos.');
  const dia = leer('fecha');
  const hora = leer('hora');
  if (hora && !dia) throw new Error('Indicá también la fecha cuando cargues un horario.');
  return {
    local: local.nombre, visitante: visitante.nombre,
    datos: {
      instancia, local_id: local.id, visitante_id: visitante.id,
      fecha_hora: hora ? fechaArgentinaParaGuardar(dia, hora) : null,
      fecha_estimada: dia && !hora ? validarDia(dia) : null,
      ...leerLlave(leer('llave'), leer('tramo')),
      ...leerMarcador(leerEstado(leer('estado') || 'programado'), leer('goles local'), leer('goles visitante')),
      estadio: leer('estadio') || null, transmision: leer('transmision') || null, nota_filial: leer('nota filial') || null,
    },
  };
}

export type PartidoPegado = ReturnType<typeof leerFila>;

export function parsearPartidos(texto: string, equipos: EquipoPosicion[]): PartidoPegado[] {
  if (texto.length > 600_000) throw new Error('El pegado es demasiado grande. Dividilo en lotes.');
  const lineas = texto.split(/\r?\n/).map((linea, indice) => ({ linea, numero: indice + 1 })).filter(({ linea }) => linea.trim());
  if (lineas.length < 2) throw new Error('Pegá el encabezado y al menos un partido.');
  if (lineas.length > LIMITE_PARTIDOS_PEGADOS + 1) throw new Error('Se admiten hasta ' + LIMITE_PARTIDOS_PEGADOS + ' partidos por lote.');
  const [primera, ...filas] = lineas;
  const separador = primera.linea.includes('\t') ? '\t' : primera.linea.includes(';') ? ';' : ',';
  const columnas = separarLinea(primera.linea, separador, primera.numero).map((nombre) => {
    const clave = normalizarFixture(nombre);
    return alias[clave] ?? clave;
  });
  const faltan = requeridas.filter((columna) => !columnas.includes(columna));
  if (faltan.length) throw new Error('Faltan columnas en el encabezado: ' + faltan.join(', ') + '.');
  const desconocidas = columnas.filter((columna) => ![...requeridas, ...opcionales].includes(columna));
  if (desconocidas.length) throw new Error('Revisá estas columnas: ' + desconocidas.map((columna) => columna || '(vacía)').join(', ') + '.');
  if (new Set(columnas).size !== columnas.length) throw new Error('Hay columnas repetidas en el encabezado.');
  const claves = new Set<string>();
  return filas.map(({ linea, numero }) => {
    try {
      const valores = separarLinea(linea, separador, numero);
      if (valores.length > columnas.length || valores.length <= Math.max(...requeridas.map((columna) => columnas.indexOf(columna)))) {
        throw new Error('Revisá la cantidad de columnas.');
      }
      const partido = leerFila(Object.fromEntries(columnas.map((columna, indice) => [columna, valores[indice] ?? ''])), equipos, numero);
      const { local_id, visitante_id, instancia, llave, tramo } = partido.datos;
      const clave = JSON.stringify([instancia.trim().toLowerCase().replace(/\s+/g, ' '), local_id, visitante_id, llave?.trim().toLowerCase().replace(/\s+/g, ' '), tramo]);
      if (claves.has(clave)) throw new Error('El partido está repetido en el pegado.');
      claves.add(clave);
      return partido;
    } catch (error) {
      const mensaje = error instanceof Error ? error.message.replace(/^Fila \d+: /, '') : 'No se pudo leer el partido.';
      throw new Error('Fila ' + numero + ': ' + mensaje);
    }
  });
}
