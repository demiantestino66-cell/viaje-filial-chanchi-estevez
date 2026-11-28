'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type ResultadoBajaSocio = 'eliminado' | 'foto-pendiente';

type DatosBaja = {
  nombre: string;
  apellido: string;
  dni: string;
  foto_url: string;
  tiene_cuenta: boolean;
  tiene_registros: boolean;
};

const fotos = supabase.storage.from('fotos-socios');
const patronFoto = /^(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|\d+(?:\.\d+){0,2}-\d+)\.(?:jpg|jpeg|png|webp)$/i;

function rutaFotoPropia(url: string) {
  const ruta = url.split('/').at(-1);
  return ruta && patronFoto.test(ruta) && fotos.getPublicUrl(ruta).data.publicUrl === url ? ruta : null;
}

async function retirarFoto(ruta: string) {
  const { data, error } = await fotos.remove([ruta]);
  if (error) return false;
  if (data.some((foto) => foto.name === ruta)) return true;

  // Storage omite objetos ausentes y fotos que todavía usa otra ficha.
  const sufijo = '%/fotos-socios/' + ruta;
  const referencias = await supabase.from('socios').select('id').limit(1)
    .or('foto_url.like.' + sufijo + ',foto_url.like.' + sufijo + '?%,foto_url.like.' + sufijo + '#%');
  if (referencias.error) return false;
  if (referencias.data.length) return true;
  const estado = await fotos.exists(ruta);
  return estado.data === false && (!estado.error || estado.error.status === 404);
}

type Props = {
  id: string;
  disabled?: boolean;
  onEliminado: (id: string, resultado: ResultadoBajaSocio) => void;
};

export function EliminarSocio({ id, disabled, onEliminado }: Props) {
  const [abierto, setAbierto] = useState(false);
  return <>
    <button
      type="button"
      aria-haspopup="dialog"
      disabled={disabled}
      onClick={() => setAbierto(true)}
      className="inline-flex min-h-11 items-center rounded-xl border border-rose-300/25 bg-rose-400/10 px-3 text-xs font-bold text-rose-200 hover:bg-rose-400/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200 disabled:opacity-50"
    >
      Eliminar
    </button>
    {abierto && <DialogoBaja id={id} onCerrar={() => setAbierto(false)} onEliminado={onEliminado} />}
  </>;
}

function DialogoBaja({ id, onCerrar, onEliminado }: Props & { onCerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const titulo = useId();
  const descripcion = useId();
  const [socio, setSocio] = useState<DatosBaja | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [fotoPendiente, setFotoPendiente] = useState<string | null>(null);

  useEffect(() => {
    const modal = dialogo.current;
    if (modal && !modal.open) modal.showModal();
    const controlador = new AbortController();

    async function consultar() {
      try {
        const resultado = await supabase.rpc('consultar_baja_socio', { p_socio: id })
          .abortSignal(controlador.signal).maybeSingle().overrideTypes<DatosBaja | null, { merge: false }>();
        if (controlador.signal.aborted) return;
        if (resultado.error) {
          setError('No pudimos verificar la ficha. Cerrá el diálogo y volvé a intentar.');
        } else if (!resultado.data) {
          setError('La ficha ya no está disponible. Actualizá el padrón e intentá de nuevo.');
        } else {
          setSocio(resultado.data);
        }
      } catch {
        if (!controlador.signal.aborted) setError('No pudimos verificar la ficha. Revisá tu conexión.');
      }
    }

    void consultar();
    return () => controlador.abort();
  }, [id]);

  function cerrar() {
    onCerrar();
    if (fotoPendiente) onEliminado(id, 'foto-pendiente');
  }

  async function confirmar() {
    if (!socio || ocupado || socio.tiene_registros) return;
    setOcupado(true);
    setError('');
    let ruta = fotoPendiente;
    try {
      if (!ruta) {
        const { data, error: errorBaja } = await supabase.from('socios').delete()
          .eq('id', id).eq('nombre', socio.nombre).eq('apellido', socio.apellido)
          .eq('dni', socio.dni).eq('foto_url', socio.foto_url).select('id').maybeSingle();
        if (errorBaja?.code === '23503') {
          setSocio({ ...socio, tiene_registros: true });
          return;
        }
        if (errorBaja) {
          setError('No pudimos confirmar la baja. Revisá tu sesión y actualizá el padrón.');
          return;
        }
        if (!data) {
          setError('La ficha cambió, ya fue dada de baja o tu sesión venció. Volvé al padrón y actualizalo.');
          return;
        }
        ruta = rutaFotoPropia(socio.foto_url);
        setFotoPendiente(ruta);
      }

      if (ruta && !await retirarFoto(ruta)) return;
      onCerrar();
      onEliminado(id, 'eliminado');
    } catch {
      if (!ruta) setError('No pudimos confirmar la baja. Revisá la conexión y actualizá el padrón.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={titulo}
      aria-describedby={descripcion}
      onCancel={(evento) => {
        evento.preventDefault();
        if (!ocupado) cerrar();
      }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-white/15 bg-slate-900 p-5 text-white shadow-2xl backdrop:bg-slate-950/80 sm:p-6"
    >
      <h2 id={titulo} className="text-lg font-bold">{fotoPendiente ? 'Baja registrada' : 'Eliminar socio'}</h2>
      <div id={descripcion} className="mt-3 space-y-3 text-sm leading-relaxed text-slate-300">
        {socio ? <>
          <p><strong className="text-white">{socio.nombre} {socio.apellido}</strong>{socio.dni && <> · DNI {socio.dni}</>}</p>
          {fotoPendiente ? (
            <p role="status">{ocupado ? 'Retirando la foto del socio…' : 'No se pudo retirar la foto. Podés reintentar ahora.'}</p>
          ) : socio.tiene_registros ? (
            <p role="alert" className="text-amber-200">
              Este socio tiene registros asociados, como viajes, inscripciones o pagos. Revisá esos vínculos antes de darlo de baja.
            </p>
          ) : <>
            <p>La ficha se eliminará del padrón y su carnet dejará de ser válido. Esta acción es definitiva.</p>
            {socio.tiene_cuenta && <p>La cuenta de acceso seguirá activa y quedará desvinculada del padrón.</p>}
          </>}
        </> : !error && <p role="status">Verificando la ficha y sus vínculos…</p>}
        {error && <p role="alert" className="text-rose-200">{error}</p>}
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={cerrar} disabled={ocupado}
          className="min-h-11 rounded-xl border border-white/15 px-4 text-sm font-semibold hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-200 disabled:opacity-50">
          {fotoPendiente || !socio && error || socio?.tiene_registros ? 'Cerrar' : 'Cancelar'}
        </button>
        {socio && !socio.tiene_registros && <button type="button" onClick={confirmar} disabled={ocupado}
          className="min-h-11 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200 disabled:opacity-50">
          {fotoPendiente ? 'Reintentar limpieza' : ocupado ? 'Eliminando…' : 'Confirmar eliminación'}
        </button>}
      </div>
    </dialog>
  );
}

export function AvisoBajaSocio({ resultado, onCerrar }: { resultado: ResultadoBajaSocio; onCerrar: () => void }) {
  return (
    <div className={'fixed bottom-4 right-4 z-40 flex max-w-[calc(100%-2rem)] items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-2xl ' +
      (resultado === 'eliminado' ? 'border-emerald-500/40 bg-emerald-950 text-emerald-100' : 'border-amber-500/40 bg-amber-950 text-amber-100')}>
      <p role="status">{resultado === 'eliminado' ? 'Socio eliminado del padrón.' : 'Socio eliminado del padrón. La foto quedó pendiente de retirar.'}</p>
      <button type="button" onClick={onCerrar} aria-label="Cerrar aviso" className="min-h-11 min-w-11 rounded-xl hover:bg-white/10">✕</button>
    </div>
  );
}
