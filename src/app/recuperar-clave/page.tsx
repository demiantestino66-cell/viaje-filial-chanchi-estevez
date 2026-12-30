'use client';

import { useState, type FormEvent } from 'react';
import { supabase } from '@/lib/supabase';
import ConsultaFilial from '@/components/ConsultaFilial';

export default function RecuperarClave() {
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [enviado, setEnviado] = useState(false);

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email')).trim();
    setOcupado(true);
    setMensaje('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + '/restablecer-clave',
      });
      if (error?.status === 429) {
        setMensaje('Hubo demasiadas solicitudes. Esperá unos minutos antes de volver a intentar.');
      } else if (error && error.code !== 'user_not_found') {
        setMensaje('No se pudo solicitar el correo. Intentá de nuevo más tarde o consultá a la comisión.');
      } else {
        setEnviado(true);
      }
    } catch {
      setMensaje('Revisá tu conexión y volvé a intentar.');
    } finally {
      setOcupado(false);
    }
  }

  return <main className="club-screen">
    <section className="club-panel mx-auto max-w-lg">
      <a href="/login">← Volver al ingreso</a>
      <p className="club-kicker">Filial Trelew · Socios y comisión</p>
      <h1>Recuperar contraseña</h1>
      {enviado ? <div role="status">
        <p>Si hay una cuenta con ese correo, recibirás un enlace para elegir otra contraseña. Revisá también el correo no deseado.</p>
        <button className="mt-4 underline" onClick={() => setEnviado(false)}>Usar otro correo</button>
      </div> : <>
        <p>Usá el correo con el que creaste tu cuenta. El código privado del carnet se solicita a la comisión.</p>
        <form method="post" className="club-form" style={{gridTemplateColumns:'1fr'}} onSubmit={enviar}>
          <label>Correo electrónico<input required type="email" name="email" autoComplete="email" /></label>
          <button disabled={ocupado}>{ocupado ? 'Solicitando…' : 'Enviar enlace'}</button>
        </form>
        <p role="alert">{mensaje}</p>
      </>}
      <ConsultaFilial motivo="acceso" />
    </section>
  </main>;
}
