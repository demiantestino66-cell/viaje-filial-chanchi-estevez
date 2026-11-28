'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { leerPosiciones, type FilaPosicion } from '@/lib/fixture';
import { guardarPosiciones, type CompetenciaAdmin, type EquipoAdmin } from '@/lib/fixture-admin';
import { ENCABEZADO_POSICIONES, normalizarFixture, parsearPosiciones, type PosicionPegada } from '@/lib/posiciones-pegado';
import { AvisoAdmin, SelectorCompetenciaAdmin, type AvisoFixture } from './ControlesFixtureAdmin';

const zonaGeneral = 'Tabla General';
const encabezados = ['Pos', 'Equipo', 'Pts', 'PJ', 'PG', 'PE', 'PP', 'GF', 'GC', 'DIF'];

function ResumenPosiciones({ filas, titulo }: { filas: (PosicionPegada & { dif?: number })[]; titulo: string }) {
  return <div className="club-table" role="region" aria-label={titulo} tabIndex={0}>
    <table>
      <caption>{titulo}</caption>
      <thead><tr>{encabezados.map((nombre) => <th key={nombre} scope="col">{nombre}</th>)}</tr></thead>
      <tbody>{filas.map((fila) => <tr key={fila.equipo_id}>
        <td>{fila.posicion}</td><td>{fila.nombre}</td><td>{fila.puntos}</td><td>{fila.pj}</td><td>{fila.pg}</td>
        <td>{fila.pe}</td><td>{fila.pp}</td><td>{fila.gf}</td><td>{fila.gc}</td><td>{fila.dif ?? fila.gf - fila.gc}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function PosicionesDeCompetencia({ competencia, equipos }: { competencia: string; equipos: EquipoAdmin[] }) {
  const [zona, setZona] = useState(zonaGeneral);
  const [texto, setTexto] = useState('');
  const [vista, setVista] = useState<{ zona: string; filas: PosicionPegada[] }>();
  const [actuales, setActuales] = useState<FilaPosicion[]>();
  const [errorLectura, setErrorLectura] = useState(false);
  const [revision, setRevision] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<AvisoFixture | null>(null);

  useEffect(() => {
    const control = new AbortController();
    void leerPosiciones(competencia, control.signal).then((filas) => {
      if (!control.signal.aborted) {
        setActuales(filas);
        setErrorLectura(false);
      }
    }).catch(() => { if (!control.signal.aborted) setErrorLectura(true); });
    return () => control.abort();
  }, [competencia, revision]);

  const zonas = [...new Set([zonaGeneral, ...(actuales ?? []).map((fila) => fila.zona)])];
  const resolverZona = (valor: string) => zonas.find((nombre) => normalizarFixture(nombre) === normalizarFixture(valor)) ?? valor.trim();
  const publicadas = (actuales ?? []).filter((fila) => fila.zona === resolverZona(zona)).map(({ equipo, ...fila }) => (
    { ...fila, nombre: equipo.nombre }
  ));

  function previsualizar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    try {
      const destino = resolverZona(zona);
      if (!destino) throw new Error('Ingresá o elegí una zona.');
      setVista({ zona: destino, filas: parsearPosiciones(texto, equipos) });
      setAviso(null);
    } catch (error) {
      setVista(undefined);
      setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : 'No se pudieron leer las filas.' });
    }
  }

  async function guardar() {
    if (!vista) return;
    setGuardando(true);
    setAviso(null);
    try {
      await guardarPosiciones(competencia, vista.zona, vista.filas);
      setAviso({ tipo: 'exito', texto: `Guardamos ${vista.filas.length} ${vista.filas.length === 1 ? 'fila' : 'filas'} en ${vista.zona}.` });
      setZona(vista.zona);
      setVista(undefined);
      setTexto('');
      setRevision(revision + 1);
    } catch (error) {
      setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : 'No pudimos guardar las posiciones.' });
    } finally { setGuardando(false); }
  }

  return <>
    {errorLectura && <div className="club-actions">
      <p role="alert">No pudimos leer las zonas y posiciones actuales.</p>
      <button type="button" onClick={() => setRevision(revision + 1)}>Reintentar</button>
    </div>}
    {!actuales && !errorLectura && <div role="status" aria-label="Cargando zonas y posiciones"><div className="club-skeleton h-20" /></div>}
    <form onSubmit={previsualizar} className="mt-4">
      <fieldset disabled={guardando}>
        <label className="grid max-w-96 gap-1">Zona
          <input list="zonas-fixture" required value={zona} onChange={(evento) => {
            setZona(evento.target.value); setVista(undefined); setAviso(null);
          }} />
          <datalist id="zonas-fixture">{zonas.map((nombre) => <option key={nombre} value={nombre} />)}</datalist>
        </label>
        <label className="mt-4 grid gap-1">Pegado masivo de posiciones
          <textarea rows={7} required value={texto} placeholder={ENCABEZADO_POSICIONES} aria-describedby="formato-posiciones"
            onChange={(evento) => { setTexto(evento.target.value); setVista(undefined); setAviso(null); }}
            className="w-full rounded-lg border border-slate-500 bg-[#071929] p-3 font-mono text-base text-white" />
        </label>
        <p id="formato-posiciones" className="text-sm">
          Pegá desde una planilla, CSV o JSON. Usá Pos, Equipo, Pts, PJ, PG, PE, PP, GF y GC. Se aceptan nombres y siglas del catálogo.
        </p>
        <div className="club-actions"><button type="submit" disabled={!actuales || errorLectura}>Previsualizar</button></div>
      </fieldset>
    </form>
    <AvisoAdmin aviso={aviso} />
    {vista && <>
      <ResumenPosiciones filas={vista.filas} titulo={`Vista previa · ${vista.zona}`} />
      <p className="text-sm">Se guardarán {vista.filas.length} {vista.filas.length === 1 ? 'equipo' : 'equipos'} en esta zona. Los demás equipos conservan sus datos.</p>
      <div className="club-actions">
        <button type="button" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar posiciones'}</button>
      </div>
    </>}
    {!vista && publicadas.length > 0 && <ResumenPosiciones filas={publicadas} titulo={`Posiciones cargadas · ${resolverZona(zona)}`} />}
  </>;
}

export function PosicionesFixtureAdmin({ competencias, equipos }: { competencias: CompetenciaAdmin[]; equipos: EquipoAdmin[] }) {
  const [competencia, setCompetencia] = useState(competencias[0].id);
  return <div>
    <h2>Posiciones por zona</h2>
    <SelectorCompetenciaAdmin competencias={competencias} valor={competencia} cambiar={setCompetencia} />
    <PosicionesDeCompetencia key={competencia} competencia={competencia} equipos={equipos} />
  </div>;
}
