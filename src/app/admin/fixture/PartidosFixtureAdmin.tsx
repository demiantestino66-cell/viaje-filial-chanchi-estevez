'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ESTADOS_PARTIDO, TRAMOS_PARTIDO, ZONA_HORARIA_FIXTURE, fechaArgentinaParaInput } from '@/lib/partidos-datos';
import {
  guardarMarcador, guardarPartido, leerPartidosAdmin, type CompetenciaAdmin, type EquipoAdmin, type PartidoAdmin,
} from '@/lib/fixture-admin';
import { AvisoAdmin, SelectorCompetenciaAdmin, type AvisoFixture } from './ControlesFixtureAdmin';
import { PegadoPartidosAdmin } from './PegadoPartidosAdmin';

const fechaLista = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA_HORARIA_FIXTURE, dateStyle: 'short', timeStyle: 'short' });
const soloFechaLista = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', dateStyle: 'short' });

function uuidPartido() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function CamposMarcador({ partido }: { partido?: PartidoAdmin }) {
  return <>
    <label>Estado<select name="estado" defaultValue={partido?.estado ?? 'programado'}>
      {Object.entries(ESTADOS_PARTIDO).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
    </select></label>
    <label>Goles local<input name="goles_local" type="number" inputMode="numeric" min="0" step="1" defaultValue={partido?.goles_local ?? ''} /></label>
    <label>Goles visitante<input name="goles_visitante" type="number" inputMode="numeric" min="0" step="1" defaultValue={partido?.goles_visitante ?? ''} /></label>
  </>;
}

function FormularioPartido({ competencia, equipos, partido, guardado, cancelar }: {
  competencia: string; equipos: EquipoAdmin[]; partido?: PartidoAdmin; guardado: () => void; cancelar: () => void;
}) {
  const idNuevo = useRef<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<AvisoFixture | null>(null);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const form = evento.currentTarget;
    const datos = new FormData(form);
    setGuardando(true);
    setAviso(null);
    try {
      const id = partido?.id ?? (idNuevo.current ??= uuidPartido());
      await guardarPartido(datos, competencia, id, partido);
      idNuevo.current = null;
      if (!partido) form.reset();
      guardado();
    } catch (error) {
      setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : 'No pudimos guardar el partido.' });
    } finally { setGuardando(false); }
  }

  return <form onSubmit={enviar}>
    <fieldset disabled={guardando}>
      <legend className="font-bold text-sky-200">{partido ? 'Editar partido' : 'Cargar partido'}</legend>
      <div className="club-form">
        <label>Fecha o instancia<input name="instancia" placeholder="Fecha 1" required defaultValue={partido?.instancia} /></label>
        <label>Fecha y hora confirmadas<input name="fecha" type="datetime-local"
          defaultValue={partido?.fecha_hora ? fechaArgentinaParaInput(partido.fecha_hora) : undefined} /></label>
        <label>Día tentativo<input name="fecha_estimada" type="date" defaultValue={partido?.fecha_estimada ?? ''} /></label>
        <label>Local<select name="local" required defaultValue={partido?.local_id ?? ''}>
          <option value="" disabled>Elegir equipo</option>
          {equipos.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
        </select></label>
        <label>Visitante<select name="visitante" required defaultValue={partido?.visitante_id ?? ''}>
          <option value="" disabled>Elegir equipo</option>
          {equipos.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
        </select></label>
        <CamposMarcador partido={partido} />
        <label>Llave (opcional)<input name="llave" maxLength={80} placeholder="Cuartos 1" defaultValue={partido?.llave ?? ''} /></label>
        <label>Tramo de la llave<select name="tramo" defaultValue={partido?.tramo ?? ''}>
          <option value="">Sin tramo</option>
          {Object.entries(TRAMOS_PARTIDO).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
        </select></label>
        <label>Estadio<input name="estadio" defaultValue={partido?.estadio ?? ''} /></label>
        <label>Transmisión<input name="transmision" defaultValue={partido?.transmision ?? ''} /></label>
      </div>
      <p className="text-sm">Usá la hora argentina. Podés dejar ambas fechas vacías o indicar solo un día tentativo.</p>
      <label className="grid gap-1">Nota pública de la filial
        <textarea name="nota_filial" rows={2} defaultValue={partido?.nota_filial ?? ''}
          className="w-full rounded-lg border border-slate-500 bg-[#071929] p-3 text-white" />
      </label>
      <div className="club-actions">
        <button type="submit">{guardando ? 'Guardando…' : 'Guardar partido'}</button>
        {partido && <button type="button" onClick={cancelar}>Cancelar edición</button>}
      </div>
    </fieldset>
    <AvisoAdmin aviso={aviso} />
  </form>;
}

function MarcadorRapido({ partido, guardado, cancelar }: { partido: PartidoAdmin; guardado: () => void; cancelar: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<AvisoFixture | null>(null);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setOcupado(true);
    setAviso(null);
    try {
      await guardarMarcador(new FormData(evento.currentTarget), partido);
      guardado();
    } catch (error) {
      setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : 'No pudimos guardar el marcador.' });
    } finally {
      setOcupado(false);
    }
  }

  return <form onSubmit={guardar} className="w-full border-t border-sky-300/20 pt-2">
    <fieldset disabled={ocupado}>
      <legend className="font-bold text-sky-200">Editar marcador y estado</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 partido-rapido"><CamposMarcador partido={partido} /></div>
      <div className="club-actions">
        <button type="submit">{ocupado ? 'Guardando…' : 'Guardar marcador'}</button>
        <button type="button" onClick={cancelar}>Cancelar</button>
      </div>
    </fieldset>
    <AvisoAdmin aviso={aviso} />
  </form>;
}

function PartidosDeCompetencia({ competencia, equipos }: { competencia: string; equipos: EquipoAdmin[] }) {
  const [estado, setEstado] = useState<PartidoAdmin['estado'] | ''>('');
  const [pagina, setPagina] = useState(0);
  const [revision, setRevision] = useState(0);
  const [partido, setPartido] = useState<PartidoAdmin>();
  const [rapido, setRapido] = useState('');
  const [aviso, setAviso] = useState<AvisoFixture | null>(null);
  const [avisoMarcador, setAvisoMarcador] = useState<AvisoFixture | null>(null);
  const [lectura, setLectura] = useState<{
    clave: string; datos?: Awaited<ReturnType<typeof leerPartidosAdmin>>; error?: string;
  }>();
  const clave = `${estado}-${pagina}-${revision}`;
  const actual = lectura?.clave === clave ? lectura : undefined;
  const listado = actual?.datos;
  const nombres = new Map(equipos.map(({ id, nombre }) => [id, nombre]));

  useEffect(() => {
    const control = new AbortController();
    void leerPartidosAdmin(competencia, estado, pagina, control.signal).then((datos) => {
      if (!control.signal.aborted) setLectura({ clave, datos });
    }).catch(() => {
      if (!control.signal.aborted) setLectura({ clave, error: 'No pudimos leer los partidos de esta competencia.' });
    });
    return () => control.abort();
  }, [competencia, estado, pagina, clave]);

  function editar(partido: PartidoAdmin) {
    setPartido(partido);
    setRapido('');
    setAviso(null);
    requestAnimationFrame(() => document.getElementById('admin-form-partido')?.scrollIntoView({ block: 'start' }));
  }

  return <>
    <PegadoPartidosAdmin competencia={competencia} equipos={equipos} guardado={() => { setPagina(0); setRevision((valor) => valor + 1); }} />
    <div id="admin-form-partido" className="mt-6 scroll-mt-6 rounded-xl border border-sky-300/25 p-3 sm:p-5">
      <FormularioPartido key={partido?.id ?? 'nuevo'} competencia={competencia} equipos={equipos} partido={partido}
        cancelar={() => setPartido(undefined)} guardado={() => {
          setPartido(undefined);
          setAviso({ tipo: 'exito', texto: 'Partido guardado.' });
          setRevision(revision + 1);
        }} />
      <AvisoAdmin aviso={aviso} />
    </div>
    <div className="mt-6">
      <h3>Partidos guardados</h3>
      <AvisoAdmin aviso={avisoMarcador} />
      <label className="my-3 grid max-w-96 gap-1">Filtrar por estado
        <select value={estado} onChange={(evento) => { setEstado(evento.target.value as typeof estado); setPagina(0); }}>
          <option value="">Todos</option>
          {Object.entries(ESTADOS_PARTIDO).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
        </select>
      </label>
      {actual?.error && <div className="club-actions">
        <p role="alert">{actual.error}</p><button type="button" onClick={() => setRevision(revision + 1)}>Reintentar</button>
      </div>}
      {!actual && <div role="status" aria-label="Cargando partidos"><div className="club-skeleton h-24" /></div>}
      {listado && !listado.partidos.length && <p>No hay partidos para este filtro.</p>}
      {listado?.partidos.length ? <ul className="grid gap-2">
        {listado.partidos.map((fila) => <li key={fila.id} className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl border border-sky-300/25 px-3 py-2">
          <div>
            <strong>{nombres.get(fila.local_id) ?? 'Local'} vs. {nombres.get(fila.visitante_id) ?? 'Visitante'}</strong>
            <p className="text-sm">{fila.instancia} · {fila.fecha_hora ? fechaLista.format(new Date(fila.fecha_hora))
              : fila.fecha_estimada ? soloFechaLista.format(new Date(fila.fecha_estimada)) + ' · Hora a confirmar' : 'Fecha a confirmar'} · {ESTADOS_PARTIDO[fila.estado]}
              {fila.goles_local !== null && fila.goles_visitante !== null && ` · ${fila.goles_local}–${fila.goles_visitante}`}</p>
          </div>
          <div className="flex flex-wrap gap-x-4">
            <button type="button" aria-expanded={rapido === fila.id} onClick={() => { setPartido(undefined); setRapido(rapido === fila.id ? '' : fila.id); setAvisoMarcador(null); }}
              aria-label={'Edición rápida de ' + nombres.get(fila.local_id) + ' vs. ' + nombres.get(fila.visitante_id)}>Edición rápida</button>
            <button type="button" onClick={() => editar(fila)} aria-label={`Editar ${nombres.get(fila.local_id)} vs. ${nombres.get(fila.visitante_id)}, ${fila.instancia}`}>Editar ficha</button>
          </div>
          {rapido === fila.id && <MarcadorRapido key={fila.revision} partido={fila} cancelar={() => setRapido('')} guardado={() => {
            setRapido('');
            setAvisoMarcador({ tipo: 'exito', texto: 'Marcador y estado guardados.' });
            setRevision((valor) => valor + 1);
          }} />}
        </li>)}
      </ul> : null}
      {(pagina > 0 || listado?.hayMas) && <nav aria-label="Páginas de partidos" className="club-actions">
        <button type="button" disabled={!pagina} onClick={() => setPagina(pagina - 1)}>Anterior</button>
        <span>Página {pagina + 1}</span>
        <button type="button" disabled={!listado?.hayMas} onClick={() => setPagina(pagina + 1)}>Siguiente</button>
      </nav>}
    </div>
  </>;
}

export function PartidosFixtureAdmin({ competencias, equipos }: { competencias: CompetenciaAdmin[]; equipos: EquipoAdmin[] }) {
  const [competencia, setCompetencia] = useState(competencias[0].id);
  return <div>
    <h2>Partidos</h2>
    <SelectorCompetenciaAdmin competencias={competencias} valor={competencia} cambiar={setCompetencia} />
    <PartidosDeCompetencia key={competencia} competencia={competencia} equipos={equipos} />
  </div>;
}
