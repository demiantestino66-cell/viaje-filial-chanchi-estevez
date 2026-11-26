const { spawn } = require('node:child_process');
const net = require('node:net');
const { setTimeout: esperar } = require('node:timers/promises');

const host = '127.0.0.1';
const direccion = puerto => 'http://' + host + ':' + puerto + '/mi-cuenta';
const proyecto = 'https://rdpmaxvrgdteymiceuzk.supabase.co';

function libre(puerto) {
  return new Promise((resolver, rechazar) => {
    const prueba = net.createServer();
    prueba.once('error', error => {
      if (['EADDRINUSE', 'EACCES'].includes(error.code)) resolver(false);
      else rechazar(error);
    });
    prueba.listen(puerto, host, () => prueba.close(() => resolver(true)));
  });
}

async function esPortal(puerto) {
  try {
    const respuesta = await fetch(direccion(puerto), { redirect: 'error', signal: AbortSignal.timeout(4000) });
    return respuesta.ok && (await respuesta.text()).includes('data-filial-proyecto="' + proyecto + '"');
  } catch { return false; }
}

async function elegirPuerto() {
  let disponible;
  for (let puerto = 3015; puerto <= 3024; puerto++) {
    if (await libre(puerto)) disponible ??= puerto;
    else if (await esPortal(puerto)) return { puerto, iniciado: true };
  }
  if (!disponible) throw Error('Los puertos 3015 a 3024 estan ocupados.');
  return { puerto: disponible, iniciado: false };
}

function abrir(puerto) {
  console.log('Portal disponible: ' + direccion(puerto));
  spawn('cmd.exe', ['/d', '/c', 'start', '""', direccion(puerto)], { windowsHide: true });
}

async function iniciar() {
  const { puerto, iniciado } = await elegirPuerto();
  if (iniciado) return abrir(puerto);
  console.log('Preparando ' + direccion(puerto) + '. Deja esta ventana abierta.');
  const next = spawn(process.execPath, [
    require.resolve('next/dist/bin/next'), 'dev', '--webpack', '--hostname', host, '--port', String(puerto),
  ], { stdio: 'inherit', env: { ...process.env, FILIAL_PRUEBAS_LOCAL: '1' } });
  let terminado = false;
  next.on('exit', codigo => { terminado = true; process.exitCode = codigo ?? 1; });
  for (let intento = 0; intento < 90 && !terminado; intento++) {
    await esperar(1000);
    if (!terminado && await esPortal(puerto)) return abrir(puerto);
  }
  if (!terminado) console.error('No se pudo comprobar la pagina. Proba en el navegador: ' + direccion(puerto));
}
if (require.main === module) iniciar().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { elegirPuerto };
