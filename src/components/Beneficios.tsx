'use client';

import { useEffect, useState } from 'react';
import { leerComercios, normalizarBusqueda, urlImagenComercio, type Comercio } from '@/lib/comercios';
import { TarjetaComercio } from './TarjetaComercio';

export default function Beneficios() {
  const [lista, setLista] = useState<Comercio[]>();
  const [rubro, setRubro] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [intento, setIntento] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    const control = new AbortController();
    void leerComercios(false, control.signal).then((filas) => {
      if (!control.signal.aborted) setLista(filas);
    }).catch(() => {
      if (!control.signal.aborted) setError('No pudimos cargar los beneficios.');
    });
    return () => control.abort();
  }, [intento]);

  const rubros = [...new Map(lista?.map(({ rubro }) => [normalizarBusqueda(rubro), rubro])).values()]
    .sort((a, b) => a.localeCompare(b, 'es-AR'));
  const consulta = normalizarBusqueda(busqueda);
  const visibles = (lista ?? []).filter((comercio) =>
    (!rubro || normalizarBusqueda(comercio.rubro) === rubro) &&
    (!consulta || normalizarBusqueda([comercio.nombre, comercio.rubro, comercio.localidad, comercio.provincia,
      comercio.direccion, comercio.beneficio, comercio.destacado].join(' ')).includes(consulta)));

  return <section id="beneficios" className="club-panel comercios-panel" aria-labelledby="titulo-beneficios">
    <header className="comercios-cabecera">
      <div>
        <p className="club-kicker">Red de la filial</p>
        <h2 id="titulo-beneficios">Comercios y beneficios</h2>
        <p>Para convenios digitales, mostrá tu código temporal al comercio antes de pagar. Si solo tenés carnet, coordiná el descuento con la comisión.</p>
        <a href="/mi-cuenta">Mis beneficios y códigos →</a>
      </div>
      <div className="grid">
        <a href="/comercio">Acceso para comercios →</a>
        <a href="/validar" className="comercios-validar">Consultar vigencia del carnet ↗</a>
      </div>
    </header>
    {lista && lista.length > 0 && <div className="comercios-filtros">
      <label>Buscar comercio<input type="search" placeholder="Nombre, barrio o beneficio" value={busqueda}
        onChange={(evento) => setBusqueda(evento.target.value)} /></label>
      <label>Rubro<select value={rubro} onChange={(evento) => setRubro(evento.target.value)}>
        <option value="">Todos los rubros</option>
        {rubros.map((nombre) => <option key={nombre} value={normalizarBusqueda(nombre)}>{nombre}</option>)}
      </select></label>
    </div>}
    {error ? <div className="club-actions"><p className="club-warn" role="alert">{error}</p>
      <button type="button" onClick={() => { setError(''); setIntento((valor) => valor + 1); }}>Reintentar</button>
    </div> : !lista ? <div className="comercios-grilla" role="status" aria-label="Cargando comercios">
      {[0, 1, 2].map((valor) => <div className="club-skeleton comercios-skeleton" key={valor} aria-hidden="true" />)}
    </div> : visibles.length > 0 ? <div className="comercios-grilla">
      {visibles.map((comercio) => <TarjetaComercio key={comercio.id} comercio={comercio} imagen={urlImagenComercio(comercio.imagen_ruta)} />)}
    </div> : <div className="comercios-vacio" role="status">
      <h3>{lista.length ? 'No encontramos comercios con esos filtros' : 'Todavía no hay comercios publicados'}</h3>
      {lista.length > 0 && <button type="button" onClick={() => { setRubro(''); setBusqueda(''); }}>Limpiar filtros</button>}
    </div>}
  </section>;
}
