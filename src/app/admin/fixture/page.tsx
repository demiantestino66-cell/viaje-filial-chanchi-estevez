'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { AdminNav } from '@/components/AdminNav';
import { useAccesoComision } from '@/lib/acceso-comision';
import { TEMPORADA_FIXTURE } from '@/lib/fixture';
import { PanelFixtureAdmin } from './PanelFixtureAdmin';

function SesionFixture() {
  const valor = useSearchParams().get('seccion');
  const seccion = valor === 'posiciones' ? 'Posiciones' : valor === 'partidos' ? 'Partidos' : 'Torneos';
  const { estado, reintentar } = useAccesoComision(seccion === 'Posiciones' ? 'posiciones' : 'fixture');
  return <>
    {estado === 'verificando' && <div role="status" aria-label="Verificando el acceso de comisión"><div className="club-skeleton h-32" /></div>}
    {estado === 'comision' && <>
      <AdminNav activa={seccion === 'Posiciones' ? 'posiciones' : 'fixture'} />
      <PanelFixtureAdmin seccion={seccion} />
    </>}
    {estado === 'error' && <div className="club-actions">
      <p role="alert">No pudimos verificar la sesión con Supabase.</p>
      <button type="button" onClick={reintentar}>Reintentar</button>
    </div>}
  </>;
}

export default function AdminFixturePage() {
  return <main className="club-screen filial-inter">
    <section className="club-panel" aria-labelledby="admin-fixture-titulo">
      <div className="flex flex-wrap justify-between gap-x-5">
        <Link href="/admin">← Administración</Link>
        <Link href="/#proximo-partido">Ver fixture público ↗</Link>
      </div>
      <h1 id="admin-fixture-titulo">Administrar fixture {TEMPORADA_FIXTURE}</h1>
      <Suspense fallback={<div role="status" aria-label="Cargando administración del fixture"><div className="club-skeleton h-32" /></div>}>
        <SesionFixture />
      </Suspense>
    </section>
  </main>;
}
