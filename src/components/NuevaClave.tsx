'use client';

import { useState, type FormEvent } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { esComision } from '@/lib/comision.mjs';

export default function NuevaClave({ cliente, usuario, recuperacion = false }: {
  cliente: SupabaseClient;
  usuario: User;
  recuperacion?: boolean;
}) {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [listo, setListo] = useState(false);
  const volver = esComision(usuario) ? '/admin' : '/mi-cuenta';

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const campos = new FormData(event.currentTarget);
    const password = String(campos.get('nueva'));
    if (password !== campos.get('confirmacion')) {
      setError('Las contraseñas no coinciden. Revisalas y volvé a intentar.');
      return;
    }
    setOcupado(true);
    setError('');
    try {
      const { data } = await cliente.auth.getUser();
      if (data.user?.id !== usuario.id) {
        setError('La sesión cambió o venció. Volvé a ingresar o solicitá otro enlace.');
        return;
      }
      const { error } = await cliente.auth.updateUser(recuperacion
        ? { password }
        : { password, current_password: String(campos.get('actual')) });
      if (error) {
        if (error.code === 'weak_password') setError('Elegí una contraseña más segura y difícil de adivinar.');
        else if (error.code === 'same_password') setError('Elegí una contraseña distinta de la actual.');
        else if (error.status === 429) setError('Esperá unos minutos antes de volver a intentar.');
        else if (recuperacion) setError('No se pudo guardar. Si el enlace venció, solicitá otro.');
        else setError('No se pudo guardar. Revisá tu contraseña actual o volvé a iniciar sesión.');
        return;
      }
      setListo(true);
      if (recuperacion) await cliente.auth.signOut({ scope: 'local' });
    } catch {
      setError('Revisá tu conexión y volvé a intentar.');
    } finally {
      setOcupado(false);
    }
  }

  if (listo) return <div role="status">
    <h1>Contraseña actualizada</h1>
    {recuperacion && <p>Ya podés ingresar con tu nueva contraseña.</p>}
    <a className="mt-4 inline-block underline" href={recuperacion ? (esComision(usuario) ? '/login' : '/mi-cuenta') : volver}>
      {recuperacion ? 'Volver al ingreso' : 'Volver a mi cuenta'}
    </a>
  </div>;

  return <>
    <a href={recuperacion ? '/' : volver}>← Volver</a>
    <h1>{recuperacion ? 'Elegí una nueva contraseña' : 'Cambiar contraseña'}</h1>
    <p className="break-all">{usuario.email}</p>
    <form className="club-form" style={{gridTemplateColumns:'1fr'}} onSubmit={guardar}>
      <input type="hidden" autoComplete="username" value={usuario.email ?? ''} />
      {!recuperacion && <label>Contraseña actual<input type="password" name="actual" required autoComplete="current-password" /></label>}
      <label>Nueva contraseña (mínimo 8 caracteres)<input name="nueva" type="password" required minLength={8} autoComplete="new-password" /></label>
      <label>Repetí la nueva contraseña<input name="confirmacion" type="password" required minLength={8} autoComplete="new-password" /></label>
      <button disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar contraseña'}</button>
    </form>
    <p role="alert">{error}</p>
    <a className="underline" href="/recuperar-clave">{recuperacion ? 'Solicitar otro enlace' : 'Olvidé mi contraseña'}</a>
  </>;
}
