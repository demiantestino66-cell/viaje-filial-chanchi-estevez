'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { esComision } from '@/lib/comision.mjs';
import { TEMPORADA_FIXTURE } from '@/lib/fixture';
import { supabase } from '@/lib/supabase';
import { PanelFixtureAdmin } from './PanelFixtureAdmin';

export default function AdminFixturePage() {
  const router = useRouter();
  const [acceso, setAcceso] = useState<'verificando' | 'comision' | 'error'>('verificando');
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true;
    const login = () => router.replace('/login?destino=fixture');
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!vigente) return;
      if (error && error.name !== 'AuthSessionMissingError' && error.status !== 401 && error.status !== 403) {
        setAcceso('error');
      } else if (esComision(data.user)) {
        setAcceso('comision');
      } else login();
    }).catch(() => { if (vigente) setAcceso('error'); });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((evento, sesion) => {
      if (vigente && (evento === 'SIGNED_OUT' || (evento === 'TOKEN_REFRESHED' && !esComision(sesion?.user)))) {
        setAcceso('verificando');
        login();
      }
    });
    return () => {
      vigente = false;
      subscription.unsubscribe();
    };
  }, [router, intento]);

  return <main className="club-screen filial-inter">
    <section className="club-panel" aria-labelledby="admin-fixture-titulo">
      <div className="flex flex-wrap justify-between gap-x-5">
        <Link href="/admin">← Administración</Link>
        <Link href="/#proximo-partido">Ver fixture público ↗</Link>
      </div>
      <h1 id="admin-fixture-titulo">Administrar fixture {TEMPORADA_FIXTURE}</h1>
      {acceso === 'comision' && <PanelFixtureAdmin />}
      {acceso === 'verificando' && <p role="status">Verificando el acceso de comisión…</p>}
      {acceso === 'error' && <div className="club-actions">
        <p role="alert">No pudimos verificar la sesión con Supabase.</p>
        <button type="button" onClick={() => { setAcceso('verificando'); setIntento(intento + 1); }}>Reintentar</button>
      </div>}
    </section>
  </main>;
}
