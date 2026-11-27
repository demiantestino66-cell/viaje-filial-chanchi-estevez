'use client';

import Image from 'next/image';
import { useCallback, useEffect, useState } from 'react';
import {
  leerCompetencias, leerPartidos, leerPosiciones, leerProximoPartido, TEMPORADA_FIXTURE,
  ESTADOS_PARTIDO, ZONA_HORARIA_FIXTURE,
  type CompetenciaFixture, type EquipoFixture, type FiltroFixture, type PartidoFixture,
} from '@/lib/fixture';
import styles from './Fixture.module.css';

const zonaHoraria = ZONA_HORARIA_FIXTURE;
const fechaLarga = new Intl.DateTimeFormat('es-AR', { timeZone: zonaHoraria, weekday: 'long', day: 'numeric', month: 'long' });
const fechaCorta = new Intl.DateTimeFormat('es-AR', { timeZone: zonaHoraria, day: 'numeric', month: 'short' });
const horario = new Intl.DateTimeFormat('es-AR', { timeZone: zonaHoraria, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const filtros: { valor: FiltroFixture; texto: string }[] = [
  { valor: 'todos', texto: 'Todos' }, { valor: 'proximos', texto: 'Próximos' }, { valor: 'jugados', texto: 'Jugados' },
];

function useLecturaFixture<T>(consultar: (signal: AbortSignal) => Promise<T>) {
  const [lectura, guardar] = useState<{ consulta: typeof consultar; datos?: T; error: boolean }>();
  const [revision, pedirRevision] = useState(0);

  useEffect(() => {
    let vigente = true;
    let peticion: AbortController | undefined;
    async function actualizar() {
      if (document.hidden || peticion) return;
      const control = new AbortController();
      peticion = control;
      const limite = window.setTimeout(() => control.abort(), 15_000);
      try {
        const datos = await consultar(control.signal);
        if (vigente) guardar({ consulta: consultar, datos, error: false });
      } catch {
        if (vigente) guardar((anterior) => ({
          consulta: consultar, datos: anterior?.consulta === consultar ? anterior.datos : undefined, error: true,
        }));
      } finally {
        window.clearTimeout(limite);
        peticion = undefined;
      }
    }

    void actualizar();
    const timer = window.setInterval(actualizar, 60_000);
    document.addEventListener('visibilitychange', actualizar);
    return () => {
      vigente = false;
      peticion?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', actualizar);
    };
  }, [consultar, revision]);

  const actual = lectura?.consulta === consultar ? lectura : undefined;
  return { datos: actual?.datos, error: actual?.error ?? false, reintentar: () => pedirRevision((valor) => valor + 1) };
}

function ErrorFixture({ mensaje, reintentar }: { mensaje: string; reintentar: () => void }) {
  return <div className={styles.error}>
    <p role="status">{mensaje}</p>
    <button type="button" onClick={reintentar}>Reintentar</button>
  </div>;
}

function Escudo({ equipo, tamano }: { equipo: EquipoFixture; tamano: 'grande' | 'mediano' | 'chico' }) {
  const [fallido, guardarFallido] = useState<string>();
  const url = equipo.escudo_url?.trim();
  const valida = url && /^(?:https:\/\/|http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?=[:/])|\/(?![\/\\]))/i.test(url);
  const medida = { grande: 112, mediano: 34, chico: 26 }[tamano];
  return <span className={`${styles.escudo} ${styles[tamano]}`} aria-hidden="true">
    {valida && url !== fallido ? (
      /* Los escudos ya se sirven desde Storage y pueden provenir de distintos proyectos locales. */
      <Image src={url} alt="" width={medida} height={medida} unoptimized
        loading={tamano === 'grande' ? 'eager' : 'lazy'} onError={() => guardarFallido(url)} />
    ) : <span className={styles.sigla}>{equipo.sigla}</span>}
  </span>;
}

function EstadoPartido({ estado }: { estado: PartidoFixture['estado'] }) {
  return <span className={`${styles.estado} ${styles[estado]}`}>{ESTADOS_PARTIDO[estado]}</span>;
}

function Marcador({ partido }: { partido: PartidoFixture }) {
  const { estado, goles_local, goles_visitante } = partido;
  if ((estado === 'finalizado' || estado === 'en_vivo') && goles_local !== null && goles_visitante !== null) {
    return <span className={styles.marcador}>
      <span className="sr-only">Resultado {goles_local} a {goles_visitante}</span>
      <span aria-hidden="true">{goles_local} – {goles_visitante}</span>
    </span>;
  }
  return <span className={styles.versus}>vs.</span>;
}

function EquipoPartido({ equipo, destacado }: { equipo: EquipoFixture; destacado: boolean }) {
  const abreviado = !destacado && equipo.nombre_corto !== equipo.nombre;
  return <div className={styles.equipoPartido}>
    <Escudo equipo={equipo} tamano={destacado ? 'grande' : 'mediano'} />
    {abreviado ? <>
      <span className="sr-only">{equipo.nombre}</span>
      <span aria-hidden="true" title={equipo.nombre}>{equipo.nombre_corto}</span>
    </> : <span>{equipo.nombre}</span>}
  </div>;
}

function DetallesPartido({ partido }: { partido: PartidoFixture }) {
  if (!partido.estadio && !partido.transmision) return null;
  return <dl className={styles.detalles}>
    {partido.estadio && <div><dt>Estadio</dt><dd>{partido.estadio}</dd></div>}
    {partido.transmision && <div><dt>TV</dt><dd>{partido.transmision}</dd></div>}
  </dl>;
}

function ProximoPartido() {
  const { datos: partido, error, reintentar } = useLecturaFixture(leerProximoPartido);

  return <section id="proximo-partido" className={`${styles.panel} ${styles.destacado}`} aria-labelledby="titulo-proximo-partido">
    <header className={styles.cabecera}>
      <div>
        <p className={styles.temporada}>Primer equipo · Temporada {TEMPORADA_FIXTURE}</p>
        <h2 id="titulo-proximo-partido">Próximo partido</h2>
      </div>
      <a href="#calendario">Ver fixture <span aria-hidden="true">↓</span></a>
    </header>
    {error && <ErrorFixture mensaje="No pudimos actualizar el próximo partido." reintentar={reintentar} />}
    {partido ? (
      <div className={styles.tarjetaPartido}>
        <div className={styles.competencia}>
          <p>{partido.competencia.nombre}<span> · {partido.instancia}</span></p>
          <EstadoPartido estado={partido.estado} />
        </div>
        <div className={styles.cruce}>
          <EquipoPartido equipo={partido.local} destacado />
          <Marcador partido={partido} />
          <EquipoPartido equipo={partido.visitante} destacado />
        </div>
        <time className={styles.fechaPrincipal} dateTime={partido.fecha_hora}>
          {fechaLarga.format(new Date(partido.fecha_hora))} · {horario.format(new Date(partido.fecha_hora))} h
          <small>Hora argentina</small>
        </time>
        <DetallesPartido partido={partido} />
        {partido.nota_filial && <p className={styles.notaFilial}><strong>Filial Trelew</strong>{partido.nota_filial}</p>}
      </div>
    ) : !error && (partido === null ? (
      <div className={styles.pretemporada}>
        <h3>Pretemporada {TEMPORADA_FIXTURE}</h3>
        <p>El próximo partido aparecerá acá cuando se confirme la fecha.</p>
      </div>
    ) : <p className={styles.mensaje} role="status">Buscando el próximo partido…</p>)}
  </section>;
}

function SeleccionarCompetencia({ competencias, valor, cambiar }: {
  competencias: CompetenciaFixture[]; valor: string; cambiar: (valor: string) => void;
}) {
  return <label className={styles.selector}>
    <span>Competencia</span>
    <select value={valor} onChange={(event) => cambiar(event.target.value)}>
      {competencias.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
    </select>
  </label>;
}

function PartidoEnCalendario({ partido }: { partido: PartidoFixture }) {
  const fecha = new Date(partido.fecha_hora);
  return <li className={styles.filaPartido}>
    <div className={styles.datosFecha}>
      <time dateTime={partido.fecha_hora}><strong>{fechaCorta.format(fecha)}</strong> · {horario.format(fecha)} h</time>
      <span>{partido.instancia}</span>
      <EstadoPartido estado={partido.estado} />
    </div>
    <div className={styles.cruce}>
      <EquipoPartido equipo={partido.local} destacado={false} />
      <Marcador partido={partido} />
      <EquipoPartido equipo={partido.visitante} destacado={false} />
    </div>
    <DetallesPartido partido={partido} />
  </li>;
}

function PaginaCalendario({ competencia, filtro, pagina, cambiar }: {
  competencia: string; filtro: FiltroFixture; pagina: number; cambiar: (pagina: number) => void;
}) {
  const consultar = useCallback(
    (signal: AbortSignal) => leerPartidos(competencia, filtro, pagina, signal), [competencia, filtro, pagina],
  );
  const { datos, error, reintentar } = useLecturaFixture(consultar);
  return <>
    {error && <ErrorFixture mensaje="No pudimos actualizar el fixture." reintentar={reintentar} />}
    {datos?.partidos.length ? (
      <ul className={styles.listaPartidos}>
        {datos.partidos.map((partido) => <PartidoEnCalendario key={partido.id} partido={partido} />)}
      </ul>
    ) : !error && <p className={styles.mensaje} role="status">
      {datos ? 'No hay partidos para esta selección.' : 'Cargando partidos…'}
    </p>}
    {(pagina > 0 || datos?.hayMas) && <nav className={styles.paginacion} aria-label="Páginas del fixture">
      <button type="button" disabled={pagina === 0} onClick={() => cambiar(pagina - 1)}>Anterior</button>
      <span aria-live="polite">Página {pagina + 1}</span>
      <button type="button" disabled={!datos?.hayMas} onClick={() => cambiar(pagina + 1)}>Siguiente</button>
    </nav>}
  </>;
}

function CalendarioCompetencia({ competencia }: { competencia: string }) {
  const [filtro, ponerFiltro] = useState<FiltroFixture>('todos');
  const [pagina, ponerPagina] = useState(0);
  return <>
    <div className={styles.filtros} role="group" aria-label="Filtrar partidos">
      {filtros.map(({ valor, texto }) => <button type="button" key={valor} aria-pressed={filtro === valor}
        onClick={() => { ponerFiltro(valor); ponerPagina(0); }}>{texto}</button>)}
    </div>
    <PaginaCalendario competencia={competencia} filtro={filtro} pagina={pagina} cambiar={ponerPagina} />
  </>;
}

function TablaPosiciones({ competencia }: { competencia: string }) {
  const [seleccion, elegirZona] = useState('');
  const consultar = useCallback((signal: AbortSignal) => leerPosiciones(competencia, signal), [competencia]);
  const { datos, error, reintentar } = useLecturaFixture(consultar);
  const zonas = [...new Set(datos?.map(({ zona }) => zona))];
  const zona = zonas.includes(seleccion) ? seleccion : zonas.find((nombre) => nombre === 'Tabla General') ?? zonas[0];

  return <>
    {error && <ErrorFixture mensaje="No pudimos actualizar las posiciones." reintentar={reintentar} />}
    {zona ? <>
      <label className={styles.selector}>
        <span>Zona</span>
        <select value={zona} onChange={(event) => elegirZona(event.target.value)}>
          {zonas.map((opcion) => <option key={opcion}>{opcion}</option>)}
        </select>
      </label>
      <div className={styles.tablaContenedor} tabIndex={0} role="region" aria-label={`Tabla de posiciones · ${zona}`}>
        <table>
          <caption className="sr-only">Posiciones · {zona}</caption>
          <thead><tr>
            {['Pos', 'Equipo', 'Pts', 'PJ', 'PG', 'PE', 'PP', 'GF', 'GC', 'DIF'].map((nombre) =>
              <th key={nombre} scope="col">{nombre}</th>)}
          </tr></thead>
          <tbody>
            {datos?.filter((fila) => fila.zona === zona).map((fila) => (
              <tr key={fila.id} className={fila.equipo.es_racing ? styles.filaRacing : undefined}>
                <td>{fila.posicion}</td>
                <th scope="row"><span className={styles.equipoTabla}>
                  <Escudo equipo={fila.equipo} tamano="chico" />{fila.equipo.nombre}
                </span></th>
                <td><strong>{fila.puntos}</strong></td>
                <td>{fila.pj}</td><td>{fila.pg}</td><td>{fila.pe}</td><td>{fila.pp}</td>
                <td>{fila.gf}</td><td>{fila.gc}</td><td>{fila.dif > 0 ? `+${fila.dif}` : fila.dif}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </> : !error && <p className={styles.mensaje} role="status">
      {datos ? 'Todavía no hay posiciones cargadas para esta competencia.' : 'Cargando posiciones…'}
    </p>}
  </>;
}

export default function Fixture() {
  const { datos: competencias, error, reintentar } = useLecturaFixture(leerCompetencias);
  const [calendario, elegirCalendario] = useState('');
  const [tabla, elegirTabla] = useState('');
  const competenciaCalendario = competencias?.find(({ id }) => id === calendario) ?? competencias?.[0];
  const competenciaTabla = competencias?.find(({ id }) => id === tabla) ?? competencias?.[0];
  const sinCompetencias = competencias ? 'Todavía no hay competencias activas para esta temporada.' : 'Cargando competencias…';

  return <div className={styles.deportes}>
    <ProximoPartido />
    <section id="calendario" className={styles.panel} aria-labelledby="titulo-calendario">
      <h2 id="titulo-calendario">Fixture por competencia</h2>
      {error && <ErrorFixture mensaje="No pudimos actualizar las competencias." reintentar={reintentar} />}
      {competencias && competenciaCalendario ? <>
        <SeleccionarCompetencia competencias={competencias} valor={competenciaCalendario.id} cambiar={elegirCalendario} />
        <CalendarioCompetencia key={competenciaCalendario.id} competencia={competenciaCalendario.id} />
      </> : !error && <p className={styles.mensaje} role="status">{sinCompetencias}</p>}
    </section>
    <section id="fixture" className={styles.panel} aria-labelledby="titulo-posiciones">
      <h2 id="titulo-posiciones">Tabla de posiciones</h2>
      {competencias && competenciaTabla ? <>
        <SeleccionarCompetencia competencias={competencias} valor={competenciaTabla.id} cambiar={elegirTabla} />
        <TablaPosiciones key={competenciaTabla.id} competencia={competenciaTabla.id} />
      </> : error ? <ErrorFixture mensaje="No pudimos cargar las competencias para las posiciones." reintentar={reintentar} />
        : <p className={styles.mensaje} role="status">{sinCompetencias}</p>}
    </section>
  </div>;
}
