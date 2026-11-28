'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  cambiarCompetenciaActiva, crearCompetencia, leerCompetenciasAdmin, leerEquiposAdmin,
  type CompetenciaAdmin, type EquipoAdmin,
} from '@/lib/fixture-admin';
import { PartidosFixtureAdmin } from './PartidosFixtureAdmin';
import { PosicionesFixtureAdmin } from './PosicionesFixtureAdmin';
import { AvisoAdmin, type AvisoFixture } from './ControlesFixtureAdmin';

const secciones = ['Torneos', 'Partidos', 'Posiciones'] as const;

function TorneosAdmin({ competencias, actualizar }: {
  competencias: CompetenciaAdmin[]; actualizar: (torneo: CompetenciaAdmin) => void;
}) {
  const [procesando, setProcesando] = useState(false);
  const [aviso, setAviso] = useState<AvisoFixture | null>(null);

  async function guardar(operacion: () => Promise<CompetenciaAdmin>, mensaje: string) {
    setProcesando(true);
    setAviso(null);
    try {
      actualizar(await operacion());
      setAviso({ tipo: 'exito', texto: mensaje });
      return true;
    } catch (error) {
      setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : 'No se pudo guardar la competencia.' });
      return false;
    } finally { setProcesando(false); }
  }

  async function crear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const form = evento.currentTarget;
    const datos = new FormData(form);
    if (await guardar(() => crearCompetencia(datos), 'Competencia creada.')) form.reset();
  }

  return <div>
    <h2>Competencias</h2>
    <form onSubmit={crear}>
      <fieldset disabled={procesando}>
        <legend className="font-bold text-sky-200">Crear competencia</legend>
        <div className="club-form">
          <label>Nombre<input name="nombre" placeholder="Torneo Apertura 2027" required /></label>
          <label>Tipo<select name="tipo"><option value="liga">Liga</option><option value="copa">Copa</option></select></label>
          <label>Orden en la portada<input name="orden" type="number" min="1" step="1" required defaultValue="1" /></label>
        </div>
        <label className="inline-flex items-center gap-2"><input name="activa" type="checkbox" defaultChecked /> Mostrar en la portada</label>
        <div className="club-actions"><button type="submit">Crear competencia</button></div>
      </fieldset>
    </form>
    <AvisoAdmin aviso={aviso} />
    {competencias.length ? <ul className="grid gap-2">
      {competencias.map((torneo) => <li key={torneo.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-300/25 px-3 py-2">
        <div><strong>{torneo.nombre}</strong><p className="text-sm">{torneo.tipo === 'liga' ? 'Liga' : 'Copa'} · {torneo.activa ? 'Activa' : 'Inactiva'}</p></div>
        <button type="button" disabled={procesando} aria-label={`${torneo.activa ? 'Desactivar' : 'Activar'} ${torneo.nombre}`}
          onClick={() => void guardar(() => cambiarCompetenciaActiva(torneo.id, !torneo.activa), torneo.activa ? 'Competencia desactivada.' : 'Competencia activada.')}>
          {torneo.activa ? 'Desactivar' : 'Activar'}
        </button>
      </li>)}
    </ul> : <p>Todavía no hay competencias cargadas.</p>}
  </div>;
}

export function PanelFixtureAdmin({ seccion }: { seccion: (typeof secciones)[number] }) {
  const [competencias, setCompetencias] = useState<CompetenciaAdmin[]>();
  const [equipos, setEquipos] = useState<EquipoAdmin[]>();
  const [error, setError] = useState('');
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const control = new AbortController();
    void Promise.all([leerCompetenciasAdmin(control.signal), leerEquiposAdmin(control.signal)])
      .then(([torneos, clubes]) => {
        if (control.signal.aborted) return;
        setCompetencias(torneos);
        setEquipos(clubes);
      }).catch(() => {
        if (!control.signal.aborted) setError('No pudimos leer el catálogo. Verificá que esté aplicada la migración del fixture en este proyecto Supabase.');
      });
    return () => control.abort();
  }, [intento]);

  function actualizar(torneo: CompetenciaAdmin) {
    setCompetencias((actuales) => [...(actuales ?? []).filter(({ id }) => id !== torneo.id), torneo]
      .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es-AR')));
  }

  if (error) return <div className="club-actions">
    <p role="alert">{error}</p>
    <button type="button" onClick={() => { setError(''); setIntento(intento + 1); }}>Reintentar</button>
  </div>;
  if (!competencias || !equipos) return <div role="status" aria-label="Cargando torneos y equipos"><div className="club-skeleton h-36" /></div>;

  return <>
    <nav className="admin-nav fixture-admin-nav" aria-label="Secciones del fixture">
      {secciones.map((opcion) => <Link key={opcion} scroll={false}
        href={opcion === 'Torneos' ? '/admin/fixture' : '/admin/fixture?seccion=' + opcion.toLowerCase()}
        aria-current={opcion === seccion ? 'page' : undefined}>{opcion}</Link>)}
    </nav>
    {seccion === 'Torneos' && <TorneosAdmin competencias={competencias} actualizar={actualizar} />}
    {seccion !== 'Torneos' && !competencias.length && <p>Creá una competencia desde Torneos para empezar.</p>}
    {seccion !== 'Torneos' && competencias.length > 0 && !equipos.length && <p>Importá primero los equipos desde ESPN.</p>}
    {competencias.length > 0 && equipos.length > 0 && seccion === 'Partidos' && <PartidosFixtureAdmin competencias={competencias} equipos={equipos} />}
    {competencias.length > 0 && equipos.length > 0 && seccion === 'Posiciones' && <PosicionesFixtureAdmin competencias={competencias} equipos={equipos} />}
  </>;
}
