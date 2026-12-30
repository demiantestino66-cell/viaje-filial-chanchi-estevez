'use client';

import Image from 'next/image';
import { useCallback, useEffect, useState } from 'react';
import {
  leerBalance, leerCompetencias, leerCruces, leerPartidos, leerPosiciones, leerProximoPartido, TEMPORADA_FIXTURE,
  ESTADOS_PARTIDO, TRAMOS_PARTIDO, ZONA_HORARIA_FIXTURE,
  type CompetenciaFixture, type EquipoFixture, type FiltroFixture, type PartidoFixture,
} from '@/lib/fixture';
import styles from './Fixture.module.css';
import { siguienteDelSorteo, torneos } from '@/lib/sorteo-2027';
import { fechaArgentinaParaInput } from '@/lib/partidos-datos';

const zonaHoraria = ZONA_HORARIA_FIXTURE;
const fechaLarga = new Intl.DateTimeFormat('es-AR', { timeZone: zonaHoraria, weekday: 'long', day: 'numeric', month: 'long' });
const fechaCorta = new Intl.DateTimeFormat('es-AR', { timeZone: zonaHoraria, day: 'numeric', month: 'short' });
const horario = new Intl.DateTimeFormat('es-AR', { timeZone: zonaHoraria, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const diaTentativo = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const collator = new Intl.Collator('es-AR', { numeric: true, sensitivity: 'base' });
const filtros: { valor: FiltroFixture; texto: string }[] = [
  { valor: 'todos', texto: 'Todos' }, { valor: 'proximos', texto: 'Próximos' }, { valor: 'jugados', texto: 'Jugados' },
];

function useLecturaFixture<T>(consultar: (signal: AbortSignal) => Promise<T>, intervalo = 300_000) {
  const [lectura, guardar] = useState<{ consulta: typeof consultar; datos?: T; error: boolean }>();
  const [revision, pedirRevision] = useState(0);

  useEffect(() => {
    let vigente = true;
    let peticion: AbortController | undefined;
    let ultimaConsulta = 0;
    async function actualizar() {
      if (document.hidden || peticion || Date.now() - ultimaConsulta < intervalo) return;
      ultimaConsulta = Date.now();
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
    const timer = window.setInterval(actualizar, intervalo);
    document.addEventListener('visibilitychange', actualizar);
    return () => {
      vigente = false;
      peticion?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', actualizar);
    };
  }, [consultar, intervalo, revision]);

  const actual = lectura?.consulta === consultar ? lectura : undefined;
  return { datos: actual?.datos, error: actual?.error ?? false, reintentar: () => pedirRevision((valor) => valor + 1) };
}

function CargandoFixture({ texto, grande = false }: { texto: string; grande?: boolean }) {
  return <div className={styles.cargando} role="status" aria-label={texto}>
    <div className={'club-skeleton ' + (grande ? styles.cargandoGrande : styles.cargandoFila)} />
    {!grande && <div className={'club-skeleton ' + styles.cargandoFila} />}
  </div>;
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
  const { datos, error, reintentar } = useLecturaFixture(leerProximoPartido, 60_000);
  const partido = datos ?? (error || datos === null
    ? siguienteDelSorteo(fechaArgentinaParaInput(new Date().toISOString()).slice(0, 10)) : null);

  return <section id="proximo-partido" className={`${styles.panel} ${styles.destacado}`} aria-labelledby="titulo-proximo-partido">
    <header className={styles.cabecera}>
      <div>
        <p className={styles.temporada}>Primer equipo · Temporada {TEMPORADA_FIXTURE}</p>
        <h2 id="titulo-proximo-partido">Próximo partido</h2>
      </div>
      <a href="#calendario">Ver fixture <span aria-hidden="true">↓</span></a>
    </header>
    {error && !partido && <ErrorFixture mensaje="No pudimos actualizar el próximo partido." reintentar={reintentar} />}
    {partido ? (
      <div className={styles.tarjetaPartido}>
        <div className={styles.competencia}>
          <p>{partido.competencia.nombre}<span> · {partido.instancia}</span></p>
          {datos ? <EstadoPartido estado={partido.estado} /> : <span>Según sorteo</span>}
        </div>
        <div className={styles.cruce}>
          <EquipoPartido equipo={partido.local} destacado />
          <Marcador partido={partido} />
          <EquipoPartido equipo={partido.visitante} destacado />
        </div>
        {partido.fecha_hora && <time className={styles.fechaPrincipal} dateTime={partido.fecha_hora}>
          {fechaLarga.format(new Date(partido.fecha_hora))} · {horario.format(new Date(partido.fecha_hora))} h
          <small>Hora argentina</small>
        </time>}
        {!partido.fecha_hora && partido.fecha_estimada && <time className={styles.fechaPrincipal} dateTime={partido.fecha_estimada}>
          Fin de semana del {diaTentativo.format(new Date(partido.fecha_estimada))}
          <small>Día y hora a confirmar</small>
        </time>}
        {error && <p className={styles.mensaje}>Sin actualización en vivo.</p>}
        <DetallesPartido partido={partido} />
        {partido.nota_filial && <p className={styles.notaFilial}><strong>Filial Trelew</strong>{partido.nota_filial}</p>}
      </div>
    ) : !error && (datos === null ? (
      <div className={styles.pretemporada}>
        <h3>Pretemporada {TEMPORADA_FIXTURE}</h3>
        <p>El próximo partido aparecerá acá cuando se confirme la fecha.</p>
      </div>
    ) : <CargandoFixture texto="Buscando el próximo partido" grande />)}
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
  const fecha = partido.fecha_hora ? new Date(partido.fecha_hora) : null;
  return <li className={styles.filaPartido}>
    <div className={styles.datosFecha}>
      {fecha && partido.fecha_hora ? <time dateTime={partido.fecha_hora}><strong>{fechaCorta.format(fecha)}</strong> · {horario.format(fecha)} h</time>
        : partido.fecha_estimada ? <time dateTime={partido.fecha_estimada}><strong>{diaTentativo.format(new Date(partido.fecha_estimada))}</strong> · Fecha tentativa</time>
          : <span>Fecha a confirmar</span>}
      {partido.tramo && <span className={styles.tramo}>{TRAMOS_PARTIDO[partido.tramo]}</span>}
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

function agruparPartidos(partidos: PartidoFixture[], nombre: (partido: PartidoFixture) => string) {
  const grupos = new Map<string, PartidoFixture[]>();
  for (const partido of partidos) {
    const clave = nombre(partido);
    const grupo = grupos.get(clave);
    if (grupo) grupo.push(partido);
    else grupos.set(clave, [partido]);
  }
  return [...grupos.entries()];
}

function globalDeLlave(partidos: PartidoFixture[]) {
  if (partidos.length !== 2) return null;
  const ida = partidos.find(({ tramo }) => tramo === 'ida');
  const vuelta = partidos.find(({ tramo }) => tramo === 'vuelta');
  if (!ida || !vuelta || ida.estado !== 'finalizado' || vuelta.estado !== 'finalizado' ||
    ida.goles_local === null || ida.goles_visitante === null || vuelta.goles_local === null || vuelta.goles_visitante === null) return null;
  const ordenIgual = ida.local.nombre === vuelta.local.nombre && ida.visitante.nombre === vuelta.visitante.nombre;
  if (!ordenIgual && (ida.local.nombre !== vuelta.visitante.nombre || ida.visitante.nombre !== vuelta.local.nombre)) return null;
  const local = ida.goles_local + (ordenIgual ? vuelta.goles_local : vuelta.goles_visitante);
  const visitante = ida.goles_visitante + (ordenIgual ? vuelta.goles_visitante : vuelta.goles_local);
  return ida.local.nombre_corto + ' ' + local + '–' + visitante + ' ' + ida.visitante.nombre_corto;
}

const etapasCopa = [/preliminar|previa/i, /32avos|treintaidosavos/i, /16avos|dieciseisavos/i, /octavos|8vos/i, /cuartos|4tos/i, /semifinal/i, /^final/i];
const ordenCopa = (fase: string) => {
  const indice = etapasCopa.findIndex((patron) => patron.test(fase));
  return indice < 0 ? etapasCopa.length : indice;
};
const ordenTramo = { unico: 0, ida: 1, vuelta: 2 };

function LlavesCompetencia({ competencia }: { competencia: string }) {
  const consultar = useCallback((signal: AbortSignal) => leerCruces(competencia, signal), [competencia]);
  const { datos, error, reintentar } = useLecturaFixture(consultar);
  const fases = agruparPartidos(datos ?? [], ({ instancia }) => instancia)
    .sort(([primera], [segunda]) => ordenCopa(primera) - ordenCopa(segunda) || collator.compare(primera, segunda));

  return <>
    {error && <ErrorFixture mensaje="No pudimos actualizar las llaves." reintentar={reintentar} />}
    {!datos && !error && <CargandoFixture texto="Cargando llaves" />}
    {datos && !datos.length && <p className={styles.mensaje}>Todavía no hay llaves eliminatorias cargadas.</p>}
    {fases.map(([fase, cruces]) => <div key={fase} className={styles.jornada}>
      <h3>{fase}</h3>
      <div className={styles.llaves}>
        {agruparPartidos(cruces, ({ llave }) => llave ?? fase)
          .sort(([primera], [segunda]) => collator.compare(primera, segunda))
          .map(([llave, partidos]) => {
            const global = globalDeLlave(partidos);
            return <article key={llave} className={styles.llave}>
              <header><h4>{llave}</h4>{global && <span>Global · {global}</span>}</header>
              <ul className={styles.listaPartidos}>
                {[...partidos].sort((a, b) => ordenTramo[a.tramo ?? 'unico'] - ordenTramo[b.tramo ?? 'unico'])
                  .map((partido) => <PartidoEnCalendario key={partido.id} partido={partido} />)}
              </ul>
            </article>;
          })}
      </div>
    </div>)}
  </>;
}

function PaginaCalendario({ competencia, filtro, pagina, cambiar, soloRacing }: {
  soloRacing: boolean;
  competencia: string; filtro: FiltroFixture; pagina: number; cambiar: (pagina: number) => void;
}) {
  const consultar = useCallback(
    (signal: AbortSignal) => leerPartidos(competencia, filtro, pagina, signal, soloRacing), [competencia, filtro, pagina, soloRacing],
  );
  const { datos, error, reintentar } = useLecturaFixture(consultar);
  return <>
    {error && <ErrorFixture mensaje="No pudimos actualizar el fixture." reintentar={reintentar} />}
    {datos?.partidos.length ? (
      agruparPartidos(datos.partidos, ({ instancia }) => instancia).map(([instancia, partidos]) => <div key={instancia} className={styles.jornada}>
        <h3>{instancia}</h3>
        <ul className={styles.listaPartidos}>{partidos.map((partido) => <PartidoEnCalendario key={partido.id} partido={partido} />)}</ul>
      </div>)
    ) : !error && (datos ? <p className={styles.mensaje} role="status">No hay partidos para esta selección.</p>
      : <CargandoFixture texto="Cargando partidos" />)}
    {(pagina > 0 || datos?.hayMas) && <nav className={styles.paginacion} aria-label="Páginas del fixture">
      <button type="button" disabled={pagina === 0} onClick={() => cambiar(pagina - 1)}>Anterior</button>
      <span aria-live="polite">Página {pagina + 1}</span>
      <button type="button" disabled={!datos?.hayMas} onClick={() => cambiar(pagina + 1)}>Siguiente</button>
    </nav>}
  </>;
}

function CalendarioCompetencia({ competencia }: { competencia: CompetenciaFixture }) {
  const [filtro, ponerFiltro] = useState<FiltroFixture>('todos');
  const [pagina, ponerPagina] = useState(0);
  const [llaves, verLlaves] = useState(false);
  const [soloRacing, elegirRacing] = useState(true);
  return <>
    {competencia.tipo === 'copa' && <div className={styles.filtros} role="group" aria-label="Vista de la copa">
      <button type="button" aria-pressed={!llaves} onClick={() => verLlaves(false)}>Partidos</button>
      <button type="button" aria-pressed={llaves} onClick={() => verLlaves(true)}>Llaves</button>
    </div>}
    {llaves ? <LlavesCompetencia competencia={competencia.id} /> : <>
      <div className={styles.filtros} role="group" aria-label="Equipos">
        <button type="button" aria-pressed={soloRacing} onClick={() => { elegirRacing(true); ponerPagina(0); }}>Solo Racing</button>
        <button type="button" aria-pressed={!soloRacing} onClick={() => { elegirRacing(false); ponerPagina(0); }}>Todos los equipos</button>
      </div>
      <div className={styles.filtros} role="group" aria-label="Filtrar partidos">
      {filtros.map(({ valor, texto }) => <button type="button" key={valor} aria-pressed={filtro === valor}
        onClick={() => { ponerFiltro(valor); ponerPagina(0); }}>{texto}</button>)}
      </div>
      <PaginaCalendario competencia={competencia.id} filtro={filtro} pagina={pagina} cambiar={ponerPagina} soloRacing={soloRacing} />
    </>}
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
    </> : !error && (datos ? <p className={styles.mensaje} role="status">Todavía no hay posiciones cargadas para esta competencia.</p>
      : <CargandoFixture texto="Cargando posiciones" />)}
  </>;
}

function CalendarioSorteo() {
  const [indice, elegir] = useState(0);
  const [todos, mostrarTodos] = useState(false);
  const [jornada, cambiar] = useState(0);
  const torneo = torneos[indice];
  const liga = torneo.fechas.length > 1;
  const partidos = liga && todos ? torneo.fechas[jornada]
    : torneo.fechas.flat().filter(p => p.local.es_racing || p.visitante.es_racing);
  return <>
    <label className={styles.selector}>Competencia
      <select value={indice} onChange={e => elegir(Number(e.target.value))}>
        {torneos.map((t, i) => <option key={t.nombre} value={i}>{t.nombre}</option>)}
      </select>
    </label>
    <p className={styles.mensaje}>{liga
      ? 'Calendario del sorteo. Los fines de semana son orientativos. Día y hora a confirmar.'
      : 'Cruce de Racing según el sorteo de Copa Argentina.'}</p>
    {liga && <div className={styles.filtros}>
      <button type="button" aria-pressed={!todos} onClick={() => mostrarTodos(false)}>Solo Racing</button>
      <button type="button" aria-pressed={todos} onClick={() => mostrarTodos(true)}>Todos los equipos</button>
    </div>}
    {liga && todos && <label className={styles.selector}>Jornada
      <select value={jornada} onChange={e => cambiar(Number(e.target.value))}>
        {torneo.fechas.map(([p], i) => <option key={i} value={i}>{p.instancia}</option>)}
      </select>
    </label>}
    {Array.from(agruparPartidos(partidos, p => p.instancia), ([titulo, filas]) =>
      <div className={styles.jornada} key={titulo}>
        <h3>{titulo}</h3>
        <ul className={styles.listaPartidos}>{filas.map(p => <PartidoEnCalendario key={p.id} partido={p} />)}</ul>
      </div>)}
  </>;
}

function Balance({competencia}: {competencia: CompetenciaFixture}) {
  const consultar = useCallback((signal: AbortSignal) => leerBalance(competencia.id, signal), [competencia.id]);
  const { datos, error, reintentar } = useLecturaFixture(consultar);
  if (error) return <ErrorFixture mensaje="No pudimos actualizar el balance de Racing." reintentar={reintentar}/>;
  if (!datos) return null;
  return <div className="mt-4 rounded-2xl bg-sky-100 p-4">
    <h3 className="font-bold">Racing · {competencia.nombre}</h3>
    {!datos.jugados ? <p>El balance aparecerá al cargar el primer resultado final de Racing.</p> :
      <dl className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-3 lg:grid-cols-6">
        {[['Jugados',datos.jugados],['Ganados',datos.ganados],['Empatados',datos.empatados],['Perdidos',datos.perdidos],['Goles a favor',datos.favor],['Goles en contra',datos.contra]].map(([label,value]) =>
          <div className="rounded-xl bg-white p-2" key={label}><dt className="text-sm">{label}</dt><dd className="text-2xl font-bold">{value}</dd></div>)}
      </dl>}
  </div>;
}

export default function Fixture() {
  const { datos: competencias, error, reintentar } = useLecturaFixture(leerCompetencias);
  const [calendario, elegirCalendario] = useState('');
  const [tabla, elegirTabla] = useState('');
  const competenciaCalendario = competencias?.find(({ id }) => id === calendario) ?? competencias?.[0];
  const competenciaTabla = competencias?.find(({ id }) => id === tabla) ?? competencias?.[0];
  const [sorteo, verSorteo] = useState(false);

  return <div className={styles.deportes}>
    <ProximoPartido />
    <section id="calendario" className={styles.panel} aria-labelledby="titulo-calendario">
      <h2 id="titulo-calendario">Fixture por competencia</h2>
      {error && <p className={styles.mensaje}>Sin actualización en vivo.</p>}
      {competenciaCalendario && <div className={styles.filtros}>
        <button type="button" aria-pressed={!sorteo} onClick={() => verSorteo(false)}>Fixture actualizado</button>
        <button type="button" aria-pressed={sorteo} onClick={() => verSorteo(true)}>Sorteo original</button>
      </div>}
      {competencias && competenciaCalendario && !sorteo ? <>
        <SeleccionarCompetencia competencias={competencias} valor={competenciaCalendario.id} cambiar={elegirCalendario} />
        <CalendarioCompetencia key={competenciaCalendario.id} competencia={competenciaCalendario} />
      </> : <CalendarioSorteo />}
    </section>
    <section id="fixture" className={styles.panel} aria-labelledby="titulo-posiciones">
      <h2 id="titulo-posiciones">Tabla de posiciones</h2>
      {competencias && competenciaTabla ? <>
        <SeleccionarCompetencia competencias={competencias} valor={competenciaTabla.id} cambiar={elegirTabla} />
        <Balance competencia={competenciaTabla} />
        <TablaPosiciones key={competenciaTabla.id} competencia={competenciaTabla.id} />
      </> : error ? <ErrorFixture mensaje="No pudimos cargar las competencias para las posiciones." reintentar={reintentar} />
        : competencias ? <p className={styles.mensaje} role="status">Todavía no hay posiciones publicadas.</p>
          : <CargandoFixture texto="Cargando competencias para la tabla" />}
    </section>
  </div>;
}
