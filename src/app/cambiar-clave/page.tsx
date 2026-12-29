'use client';

import NuevaClave from '@/components/NuevaClave';
import { useSesion } from '@/lib/use-sesion';
import { supabase } from '@/lib/supabase';

export default function CambiarClave() {
  const usuario = useSesion();
  return <main className="club-screen">
    <section className="club-panel mx-auto max-w-lg">
      <p className="club-kicker">Filial Trelew · Seguridad</p>
      {usuario === undefined ? <p>Consultando sesión…</p> : usuario
        ? <NuevaClave key={usuario.id} cliente={supabase} usuario={usuario} />
        : <a href="/login">Iniciá sesión para cambiar tu contraseña</a>}
    </section>
  </main>;
}
