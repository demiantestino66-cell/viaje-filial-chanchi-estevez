import { createClient } from '@supabase/supabase-js';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { esComision } from '../src/lib/comision.mjs';

const competencias = new Map([
  ['arg.1', 'Primera División argentina'],
  ['arg.copa', 'Copa Argentina'],
  ['conmebol.libertadores', 'Copa Libertadores'],
  ['conmebol.sudamericana', 'Copa Sudamericana'],
]);
const racingId = '15'; // Racing Club de Avellaneda en ESPN.
const firmaPng = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const texto = (valor) => typeof valor === 'string' ? valor.normalize('NFC').trim() : '';
const rutaEscudo = (espnId) => `espn/${espnId}.png`;
const idDelEscudo = (url) => url?.match(/\/storage\/v1\/object\/public\/escudos\/espn\/(\d+)\.png$/)?.[1];

function urlEscudo(escudos) {
  if (!Array.isArray(escudos)) return undefined;
  const validos = escudos.filter((escudo) =>
    typeof escudo?.href === 'string' && /^https:\/\/a\.espncdn\.com\/i\/teamlogos\/soccer\/[^?#]+\.png$/i.test(escudo.href));
  return (validos.find(({ rel }) => Array.isArray(rel) && rel.includes('default')) ?? validos[0])?.href;
}

async function consultarEspn(url) {
  const respuesta = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20_000) });
  if (!respuesta.ok) throw new Error(`ESPN respondió HTTP ${respuesta.status}`);
  return respuesta;
}

async function leerCompetencia(codigo, etiqueta) {
  const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${codigo}/teams?limit=200`;
  try {
    const datos = await (await consultarEspn(url)).json();
    const liga = datos.sports?.[0]?.leagues?.find(({ slug }) => slug === codigo);
    if (!Array.isArray(liga?.teams) || liga.teams.length === 0) {
      throw new Error('lista de equipos vacía o en un formato desconocido');
    }
    const equipos = liga.teams.map(({ team }) => {
      const espnId = String(team?.id ?? '');
      const esRacing = espnId === racingId;
      const nombre = esRacing ? 'Racing Club' : texto(team?.displayName) || texto(team?.name);
      if (!/^\d+$/.test(espnId) || !nombre) throw new Error('equipo sin identificador o nombre');

      const nombreCorto = esRacing ? 'Racing' : texto(team.shortDisplayName) || nombre;
      const sigla = (texto(team.abbreviation) || nombreCorto).normalize('NFD')
        .toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
      return {
        espnId,
        nombre,
        nombre_corto: nombreCorto,
        sigla: esRacing ? 'RAC' : sigla || espnId.slice(0, 4),
        es_racing: esRacing,
        escudo: urlEscudo(team.logos),
      };
    });
    return { etiqueta, temporada: liga.season?.year, equipos };
  } catch (error) {
    throw new Error(`${etiqueta}: ${error.cause?.message ?? error.message}`, { cause: error });
  }
}

async function leerCatalogo() {
  const listas = await Promise.all([...competencias].map(([codigo, etiqueta]) => leerCompetencia(codigo, etiqueta)));
  const porId = new Map();
  for (const { etiqueta, temporada, equipos } of listas) {
    console.log(`${etiqueta}${temporada ? ` (${temporada})` : ''}: ${equipos.length} equipos`);
    for (const equipo of equipos) {
      const anterior = porId.get(equipo.espnId);
      if (!anterior || (!anterior.escudo && equipo.escudo)) porId.set(equipo.espnId, equipo);
    }
  }

  const equipos = [...porId.values()];
  if (!porId.has(racingId)) throw new Error('Racing Club de Avellaneda no aparece en el catálogo de ESPN');
  if (new Set(equipos.map(({ nombre }) => nombre)).size !== equipos.length) {
    throw new Error('ESPN devolvió el mismo nombre para dos equipos distintos');
  }
  return equipos;
}

async function pedirCredenciales() {
  if (!stdin.isTTY) throw new Error('Ingresá las credenciales desde una terminal interactiva');
  let ocultar = false;
  const salida = new Writable({
    write(fragmento, codificacion, listo) {
      if (ocultar) listo();
      else stdout.write(fragmento, codificacion, listo);
    },
  });
  const terminal = createInterface({ input: stdin, output: salida, terminal: true, historySize: 0 });
  const cancelar = new AbortController();
  terminal.on('SIGINT', () => cancelar.abort());
  terminal.on('close', () => cancelar.abort());
  try {
    const email = (await terminal.question('Correo de la comisión: ', { signal: cancelar.signal })).trim();
    if (!email) throw new Error('El correo es obligatorio');
    ocultar = true;
    stdout.write('Contraseña de Supabase: ');
    const password = await terminal.question('', { signal: cancelar.signal });
    if (!password) throw new Error('La contraseña es obligatoria');
    return { email, password };
  } finally {
    terminal.close();
    if (ocultar) stdout.write('\n');
  }
}

async function abrirSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !clave) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL y/o NEXT_PUBLIC_SUPABASE_ANON_KEY');

  const destino = new URL(url);
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(destino.hostname);
  if (destino.protocol !== 'https:' && !(local && destino.protocol === 'http:')) {
    throw new Error('La URL de Supabase debe usar HTTPS fuera del entorno local');
  }
  console.log(`Proyecto Supabase: ${destino.origin}`);
  const cliente = createClient(url, clave, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { data, error } = await cliente.auth.signInWithPassword(await pedirCredenciales());
  if (error || !data?.session) throw new Error(`Falló el inicio de sesión: ${error?.message ?? 'sesión ausente'}`);
  if (!esComision(data.user)) throw new Error('La cuenta no tiene permiso de comisión');
  return cliente;
}

async function planificarImportacion(cliente, equipos) {
  const existentes = [];
  const tamanoPagina = 200;
  for (let inicio = 0; ; inicio += tamanoPagina) {
    const { data, error } = await cliente.from('equipos').select('id,nombre,escudo_url,es_racing')
      .order('id').range(inicio, inicio + tamanoPagina - 1);
    if (error) throw new Error(`No se pudo leer la tabla equipos: ${error.message}`);
    existentes.push(...data);
    if (data.length < tamanoPagina) break;
  }

  const porNombre = new Map(existentes.map((equipo) => [equipo.nombre, equipo]));
  const porEscudo = new Map();
  for (const equipo of existentes) {
    const espnId = idDelEscudo(equipo.escudo_url);
    if (!espnId) continue;
    if (porEscudo.has(espnId)) throw new Error(`El escudo de ESPN ${espnId} está asignado a dos equipos en Supabase`);
    porEscudo.set(espnId, equipo);
  }
  const racing = existentes.find(({ es_racing }) => es_racing);
  const asignados = new Set();
  return equipos.map((equipo) => {
    const mismoNombre = porNombre.get(equipo.nombre);
    const mismaIdentidad = porEscudo.get(equipo.espnId);
    const guardado = mismaIdentidad ?? (equipo.es_racing ? racing : undefined) ?? mismoNombre;
    if (guardado) {
      const idGuardado = idDelEscudo(guardado.escudo_url);
      if ((mismoNombre && mismoNombre !== guardado) || (equipo.es_racing && racing && racing !== guardado) ||
          (!equipo.es_racing && guardado.es_racing) || (idGuardado && idGuardado !== equipo.espnId) ||
          asignados.has(guardado.id)) {
        throw new Error(`Identidad ambigua en Supabase para ${equipo.nombre} (ESPN ${equipo.espnId})`);
      }
      asignados.add(guardado.id);
    }
    return { equipo, id: guardado?.id };
  });
}

async function guardarEquipo(cliente, bucket, { equipo, id }) {
  const { espnId, escudo, ...fila } = equipo;
  if (escudo) {
    const imagen = Buffer.from(await (await consultarEspn(escudo)).arrayBuffer());
    if (!imagen.subarray(0, firmaPng.length).equals(firmaPng)) {
      throw new Error('el escudo que devolvió ESPN no es PNG');
    }

    const ruta = rutaEscudo(espnId);
    const { error } = await bucket.upload(ruta, imagen, {
      contentType: 'image/png', cacheControl: '300', upsert: true,
    });
    if (error) throw new Error(`no se pudo subir el escudo: ${error.message}`);
    fila.escudo_url = bucket.getPublicUrl(ruta).data.publicUrl;
  }

  // Si ESPN no ofrece escudo, omitir escudo_url conserva la imagen que ya tenga la fila.
  // Si se reconoce una fila existente, su UUID conserva las referencias del fixture.
  if (id) fila.id = id;
  const { error } = await cliente.from('equipos').upsert(fila, { onConflict: id ? 'id' : 'nombre' });
  if (error) throw new Error(`no se pudo guardar el equipo: ${error.message}`);
}

async function main() {
  const { values } = parseArgs({ options: { simular: { type: 'boolean' }, help: { type: 'boolean' } } });
  if (values.help) {
    console.log('Ver el catálogo: node scripts/importar-escudos.mjs --simular');
    console.log('Cargar equipos y escudos: node --env-file=.env.local scripts/importar-escudos.mjs');
    return;
  }

  const equipos = await leerCatalogo();
  const sinEscudo = equipos.filter(({ escudo }) => !escudo);
  console.log(`${equipos.length} equipos únicos, ${equipos.length - sinEscudo.length} con escudo PNG listado`);
  if (sinEscudo.length) console.log(`Sin escudo en ESPN: ${sinEscudo.map(({ nombre }) => nombre).join(', ')}`);
  if (values.simular) return;

  const cliente = await abrirSupabase();
  const plan = await planificarImportacion(cliente, equipos);
  const bucket = cliente.storage.from('escudos');
  let guardados = 0;
  for (let inicio = 0; inicio < plan.length; inicio += 5) {
    const lote = plan.slice(inicio, inicio + 5);
    const resultados = await Promise.allSettled(lote.map((entrada) => guardarEquipo(cliente, bucket, entrada)));
    for (const [indice, resultado] of resultados.entries()) {
      if (resultado.status === 'fulfilled') guardados++;
      else console.error(`${lote[indice].equipo.nombre}: ${resultado.reason.cause?.message ?? resultado.reason.message}`);
    }
  }
  console.log(`Equipos cargados o actualizados: ${guardados} de ${plan.length}`);
  if (guardados !== plan.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.name === 'AbortError' ? 'Importación cancelada' : error.message);
  process.exitCode = error.name === 'AbortError' ? 130 : 1;
});
