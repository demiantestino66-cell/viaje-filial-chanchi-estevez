'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import NuevaClave from '@/components/NuevaClave';

// El enlace puede abrirse en un navegador que ya tiene otra cuenta activa.
// La sesión de recuperación vive únicamente en memoria y se descarta al salir.
async function validarEnlace() {
  const datos = new URLSearchParams(window.location.hash.slice(1));
  window.history.replaceState(window.history.state, '', '/restablecer-clave');
  const access_token = datos.get('access_token');
  const refresh_token = datos.get('refresh_token');
  if (datos.get('type') !== 'recovery' || !access_token || !refresh_token || datos.has('error')) return null;
  const cliente = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { detectSessionInUrl: false, persistSession: false, autoRefreshToken: false, storageKey: 'filial-recuperacion' },
  });
  const { data, error } = await cliente.auth.setSession({ access_token, refresh_token });
  if (error || !data.user) return null;
  return { cliente, usuario: data.user };
}

export default function RestablecerClave() {
  const solicitud = useRef<ReturnType<typeof validarEnlace> | null>(null);
  const [cuenta, setCuenta] = useState<Awaited<ReturnType<typeof validarEnlace>>>();
  useEffect(() => {
    solicitud.current ??= validarEnlace();
    void solicitud.current.then(setCuenta).catch(() => setCuenta(null));
  }, []);

  return <main className="club-screen">
    <section className="club-panel mx-auto max-w-lg">
      <p className="club-kicker">Filial Trelew · Recuperación</p>
      {cuenta === undefined ? <p>Verificando enlace…</p> : cuenta
        ? <NuevaClave {...cuenta} recuperacion />
        : <><h1>No pudimos validar el enlace</h1>
          <p>Puede haber vencido o haber sido usado. Abrí el último correo o pedí uno nuevo.</p>
          <a className="underline" href="/recuperar-clave">Solicitar otro enlace</a></>}
    </section>
  </main>;
}
