export type EquipoPosicion = { id: string; nombre: string; nombre_corto: string; sigla: string };

export type PosicionPegada = {
  equipo_id: string;
  nombre: string;
  posicion: number;
  puntos: number;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  gf: number;
  gc: number;
};

const columnas = ['posicion', 'equipo', 'puntos', 'pj', 'pg', 'pe', 'pp', 'gf', 'gc'];
export const ENCABEZADO_POSICIONES = 'Pos\tEquipo\tPts\tPJ\tPG\tPE\tPP\tGF\tGC';

export const normalizarFixture = (valor: string) => valor.normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLocaleLowerCase('es-AR').replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim();

function clave(nombre: string) {
  const base = normalizarFixture(nombre);
  if (base === 'pos' || base === 'puesto' || nombre.trim() === '#') return 'posicion';
  if (base === 'nombre' || base === 'club') return 'equipo';
  if (base === 'pts' || base === 'ptos') return 'puntos';
  return base;
}

export function separarLinea(linea: string, separador: string, fila: number) {
  const partes = [];
  let texto = '';
  let entreComillas = false;
  for (let indice = 0; indice < linea.length; indice++) {
    const caracter = linea[indice];
    if (caracter === '"') {
      if (entreComillas && linea[indice + 1] === '"') {
        texto += caracter;
        indice++;
      } else entreComillas = !entreComillas;
    } else if (caracter === separador && !entreComillas) {
      partes.push(texto.trim());
      texto = '';
    } else texto += caracter;
  }
  if (entreComillas) throw new Error(`Fila ${fila}: hay comillas sin cerrar.`);
  partes.push(texto.trim());
  return partes;
}

function leerFilas(texto: string) {
  const fuente = texto.trim();
  if (!fuente) throw new Error('Pegá al menos una fila de posiciones.');
  if (fuente.startsWith('[') || fuente.startsWith('{')) {
    let filas: unknown;
    try { filas = JSON.parse(fuente); } catch { throw new Error('El JSON tiene un formato inválido.'); }
    if (!Array.isArray(filas) || filas.some((fila) => !fila || typeof fila !== 'object' || Array.isArray(fila))) {
      throw new Error('El JSON debe ser una lista de objetos, uno por equipo.');
    }
    return filas.map((fila: Record<string, unknown>, indice) => ({
      numero: indice + 1,
      campos: Object.fromEntries(Object.entries(fila).map(([columna, valor]) => [clave(columna), valor])),
    }));
  }

  const lineas = fuente.split(/\r?\n/).map((linea, indice) => ({ linea, numero: indice + 1 }))
    .filter(({ linea }) => linea.trim());
  const primera = lineas[0].linea;
  const separador = primera.includes('\t') ? '\t' : primera.includes(';') ? ';' : ',';
  const encabezado = separarLinea(primera, separador, 1).map(clave);
  const tieneEncabezado = encabezado.includes('equipo') || encabezado.includes('posicion');
  const orden = tieneEncabezado ? encabezado : columnas;

  if (tieneEncabezado) {
    const faltan = columnas.filter((columna) => !orden.includes(columna));
    if (faltan.length) throw new Error(`Faltan columnas en el encabezado: ${faltan.join(', ')}.`);
    if (columnas.some((columna) => orden.indexOf(columna) !== orden.lastIndexOf(columna))) {
      throw new Error('Hay columnas repetidas en el encabezado.');
    }
  }

  return lineas.slice(tieneEncabezado ? 1 : 0).map(({ linea, numero }) => {
    const valores = separarLinea(linea, separador, numero);
    if (valores.length !== orden.length && (tieneEncabezado || valores.length !== columnas.length + 1)) {
      throw new Error(`Fila ${numero}: revisá la cantidad de columnas.`);
    }
    return { numero, campos: Object.fromEntries(orden.map((nombre, indice) => [nombre, valores[indice]])) };
  });
}

export function enteroFixture(valor: unknown, minimo: number, etiqueta: string) {
  if ((typeof valor !== 'number' && typeof valor !== 'string') || !/^[+-]?\d+$/.test(String(valor).trim())) {
    throw new Error(`${etiqueta} debe ser un número entero.`);
  }
  const numero = Number(valor);
  if (!Number.isSafeInteger(numero) || numero < minimo || numero > 2147483647) {
    throw new Error(`${etiqueta} debe ser un entero entre ${minimo} y 2147483647.`);
  }
  return numero;
}

export function resolverEquipoFixture(nombre: string, equipos: EquipoPosicion[], numero: number) {
  const buscado = normalizarFixture(nombre);
  if (!buscado) throw new Error('Fila ' + numero + ': falta el nombre del equipo.');
  const exactos = equipos.filter((equipo) => normalizarFixture(equipo.nombre) === buscado);
  const coincidencias = exactos.length ? exactos : equipos.filter((equipo) =>
    normalizarFixture(equipo.nombre_corto) === buscado || normalizarFixture(equipo.sigla) === buscado);
  if (!coincidencias.length) throw new Error('Fila ' + numero + ': «' + nombre + '» no está en el catálogo de equipos.');
  if (coincidencias.length > 1) throw new Error('Fila ' + numero + ': «' + nombre + '» coincide con varios equipos. Usá el nombre completo.');
  return coincidencias[0];
}

export function parsearPosiciones(texto: string, equipos: EquipoPosicion[]): PosicionPegada[] {
  const filas = leerFilas(texto);
  if (!filas.length) throw new Error('Pegá al menos una fila de posiciones.');
  const usados = new Set<string>();

  return filas.map(({ numero, campos }) => {
    const nombre = typeof campos.equipo === 'string' ? campos.equipo.trim() : '';
    const equipo = resolverEquipoFixture(nombre, equipos, numero);
    if (usados.has(equipo.id)) throw new Error(`Fila ${numero}: ${equipo.nombre} aparece más de una vez.`);
    usados.add(equipo.id);

    const leer = (columna: string, minimo = 0) => enteroFixture(campos[columna], minimo, `Fila ${numero}, ${columna.toUpperCase()}`);
    const posicion = typeof campos.posicion === 'string' ? campos.posicion.replace(/\.$/, '') : campos.posicion;
    const fila = {
      equipo_id: equipo.id, nombre: equipo.nombre, posicion: enteroFixture(posicion, 1, `Fila ${numero}, POSICIÓN`),
      puntos: leer('puntos', -2147483648),
      pj: leer('pj'), pg: leer('pg'), pe: leer('pe'), pp: leer('pp'), gf: leer('gf'), gc: leer('gc'),
    };
    if (fila.pj !== fila.pg + fila.pe + fila.pp) throw new Error(`Fila ${numero}: PJ debe ser igual a PG + PE + PP.`);
    return fila;
  }).sort((a, b) => a.posicion - b.posicion);
}
