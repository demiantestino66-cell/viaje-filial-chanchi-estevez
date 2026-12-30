import test from 'node:test';
import assert from 'node:assert/strict';
import { datosPublicacion, estado, horaArgentina, tipoDe } from './agenda.ts';

function aviso(tipo) {
  const datos = new FormData();
  datos.set('tipo', tipo);
  datos.set('titulo', '  Encuentro en Trelew  ');
  datos.set('desde', '2027-01-05T22:00');
  datos.set('hasta', '2027-01-06T10:00');
  datos.set('fecha_actividad', '2027-01-08T20:00');
  return datos;
}

test('La fecha del viaje es independiente del retiro del anuncio y usa hora argentina', () => {
  const n = datosPublicacion(aviso('viajes'));
  assert.equal(n.desde, '2027-01-06T01:00:00.000Z');
  assert.equal(n.fecha_actividad, '2027-01-08T23:00:00.000Z');
  assert.equal(horaArgentina(Date.parse(n.hasta)), '2027-01-06T10:00');
  assert.equal(tipoDe(n), 'viajes');
});

test('Los eventos conservan el canal de novedades y su categoría propia', () => {
  const n = datosPublicacion(aviso('eventos'));
  assert.equal(n.tema, 'novedades');
  assert.equal(tipoDe(n), 'eventos');
  assert.equal(datosPublicacion(aviso('novedades')).fecha_actividad, null);
});

test('No se aceptan plazos invertidos ni fechas de actividad anteriores a la publicación', () => {
  for (const campo of ['hasta', 'fecha_actividad']) {
    const datos = aviso('eventos');
    datos.set(campo, '2027-01-01T12:30');
    assert.throws(()=>datosPublicacion(datos));
    datos.delete(campo);
    assert.throws(()=>datosPublicacion(datos));
  }
});

test('La pausa y la baja prevalecen sobre el período de visibilidad', () => {
  const n = {...datosPublicacion(aviso('novedades')), activa:true};
  const inicio = Date.parse(n.desde);
  assert.equal(estado(n, inicio - 1), 'Programada');
  assert.equal(estado(n, inicio), 'Publicada');
  assert.equal(estado(n, Date.parse(n.hasta)), 'Vencida');
  assert.equal(estado({...n, activa:false}, inicio), 'Pausada');
  assert.equal(estado({...n, activa:false, eliminando:true}, inicio), 'Baja pendiente');
});
