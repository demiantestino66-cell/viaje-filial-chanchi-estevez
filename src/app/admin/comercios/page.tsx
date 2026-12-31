'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AdminNav } from '@/components/AdminNav';
import { TarjetaComercio } from '@/components/TarjetaComercio';
import { useAccesoComision } from '@/lib/acceso-comision';
import {
  RUBROS_COMERCIOS, cambiarEstadoComercio, eliminarComercio, guardarComercio, leerComercios, nuevoBorrador,
  prepararImagenComercio, urlImagenComercio, type BorradorComercio, type Comercio,
} from '@/lib/comercios';
import { AvisoAdmin, type AvisoFixture } from '../fixture/ControlesFixtureAdmin';

const principales = [
  { clave: 'nombre', texto: 'Nombre', largo: 120, requerido: true },
  { clave: 'rubro', texto: 'Rubro o categoría', largo: 60, requerido: true },
  { clave: 'destacado', texto: 'Beneficio destacado', largo: 80, ejemplo: '20% de descuento' },
] as const;
const contacto = [
  { clave: 'direccion', texto: 'Dirección', largo: 180 },
  { clave: 'localidad', texto: 'Localidad', largo: 100, requerido: true },
  { clave: 'provincia', texto: 'Provincia', largo: 80, requerido: true },
  { clave: 'whatsapp', texto: 'Teléfono o WhatsApp', largo: 30, tipo: 'tel', ejemplo: '+54 9 280 …' },
  { clave: 'instagram', texto: 'Instagram', largo: 180, ejemplo: '@comercio o enlace del perfil' },
  { clave: 'mapa_url', texto: 'Enlace de Google Maps', largo: 1200, tipo: 'url', ejemplo: 'Opcional si cargás la dirección' },
] as const;

type Campo = {
  clave: Exclude<keyof BorradorComercio, 'activo'>; texto: string; largo: number;
  requerido?: boolean; ejemplo?: string; tipo?: 'tel' | 'url';
};

function EditorComercios() {
  const [lista, setLista] = useState<Comercio[]>();
  const [errorLectura, setErrorLectura] = useState('');
  const [intento, setIntento] = useState(0);
  const [borrador, setBorrador] = useState(nuevoBorrador);
  const [editado, setEditado] = useState<Comercio>();
  const [confirmando, setConfirmando] = useState('');
  const [imagen, setImagen] = useState<{ archivo: Blob; url: string } | null>(null);
  const [quitarImagen, setQuitarImagen] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [preparando, setPreparando] = useState(false);
  const [aviso, setAviso] = useState<AvisoFixture | null>(null);
  const idNuevo = useRef<string | null>(null);
  const selectorArchivo = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLElement>(null);
  const nombreInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const control = new AbortController();
    void leerComercios(true, control.signal).then((datos) => {
      if (!control.signal.aborted) setLista(datos);
    }).catch(() => {
      if (!control.signal.aborted) setErrorLectura('No pudimos cargar el listado de comercios.');
    });
    return () => control.abort();
  }, [intento]);

  useEffect(() => () => { if (imagen) URL.revokeObjectURL(imagen.url); }, [imagen]);

  function cambiar<Clave extends keyof BorradorComercio>(clave: Clave, valor: BorradorComercio[Clave]) {
    setBorrador((actual) => ({ ...actual, [clave]: valor }));
  }
  function editar(comercio?: Comercio) {
    setEditado(comercio);
    setBorrador(nuevoBorrador(comercio));
    setImagen(null);
    setQuitarImagen(false);
    setConfirmando('');
    idNuevo.current = null;
    if (selectorArchivo.current) selectorArchivo.current.value = '';
    if (comercio) {
      editor.current?.scrollIntoView({ block: 'start' });
      nombreInput.current?.focus({ preventScroll: true });
    }
  }

  async function elegirArchivo(evento: ChangeEvent<HTMLInputElement>) {
    const input = evento.currentTarget;
    const archivo = input.files?.[0];
    if (!archivo) return;
    setPreparando(true);
    setAviso(null);
    try {
      const optimizada = await prepararImagenComercio(archivo);
      if (!input.isConnected) return;
      setImagen({ archivo: optimizada, url: URL.createObjectURL(optimizada) });
      setQuitarImagen(false);
    } catch (error) {
      if (selectorArchivo.current) selectorArchivo.current.value = '';
      setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : 'No pudimos preparar la imagen.' });
    } finally { setPreparando(false); }
  }

  function actualizar(fila: Comercio) {
    setLista((actual) => [...(actual ?? []).filter(({ id }) => id !== fila.id), fila]
      .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es-AR')));
  }

  async function ejecutar(operacion: () => Promise<string>) {
    setOcupado(true);
    setAviso(null);
    try { setAviso({ tipo: 'exito', texto: await operacion() }); }
    catch (error) { setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : 'No se pudo completar el cambio.' }); }
    finally { setOcupado(false); }
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    await ejecutar(async () => {
      const id = editado?.id ?? (idNuevo.current ??= crypto.randomUUID());
      const { comercio, imagenLimpia } = await guardarComercio(id, borrador, editado, imagen?.archivo ?? null, quitarImagen);
      actualizar(comercio);
      editar();
      return imagenLimpia ? 'Comercio guardado.' : 'Comercio guardado. La imagen anterior quedó en Storage.';
    });
  }

  const imagenTarjeta = imagen?.url ?? (quitarImagen ? null : urlImagenComercio(editado?.imagen_ruta ?? null));
  const rubros = [...new Set([...RUBROS_COMERCIOS, ...(lista ?? []).map(({ rubro }) => rubro)])];

  function campo({ clave, texto, largo, requerido, ejemplo, tipo }: Campo) {
    return <label key={clave}>{texto}<input ref={clave === 'nombre' ? nombreInput : undefined} type={tipo ?? 'text'}
      list={clave === 'rubro' ? 'rubros-comercios' : undefined} value={borrador[clave]} maxLength={largo} required={requerido}
      placeholder={ejemplo} onChange={(evento) => cambiar(clave, evento.target.value)} /></label>;
  }

  return <>
    <section ref={editor} className="editor-comercios" aria-labelledby="titulo-editor-comercios">
      <form onSubmit={guardar}>
        <fieldset disabled={ocupado || preparando || !lista}>
          <legend id="titulo-editor-comercios">{editado ? 'Editar comercio' : 'Nuevo comercio'}</legend>
          <div className="club-form">{principales.map(campo)}</div>
          <datalist id="rubros-comercios">{rubros.map((rubro) => <option value={rubro} key={rubro} />)}</datalist>
          <label className="editor-texto">Descripción del beneficio<textarea required maxLength={600} rows={3}
            value={borrador.beneficio} onChange={(evento) => cambiar('beneficio', evento.target.value)} /></label>
          <details className="editor-detalles" open={editado !== undefined || undefined}>
            <summary>Dirección y contacto</summary>
            <div className="club-form">{contacto.map(campo)}</div>
          </details>
          <details className="editor-detalles">
            <summary>Condiciones, vigencia y orden</summary>
            <label className="editor-texto">Condiciones<textarea maxLength={600} rows={2}
              value={borrador.condiciones} onChange={(evento) => cambiar('condiciones', evento.target.value)} /></label>
            <div className="club-form">
              <label>Vigente hasta<input type="date" value={borrador.vigente_hasta}
                onChange={(evento) => cambiar('vigente_hasta', evento.target.value)} /></label>
              <label>Orden<input type="number" min="1" max="9999" step="1" required value={borrador.orden}
                onChange={(evento) => cambiar('orden', evento.target.value)} /></label>
            </div>
          </details>
          <label className="editor-texto">Logo o foto<input ref={selectorArchivo} type="file"
            accept="image/jpeg,image/png,image/webp" onChange={(evento) => void elegirArchivo(evento)} />
            <small>JPG, PNG o WebP. La imagen se reduce antes de subirla.</small>
          </label>
          {(imagen || (editado?.imagen_ruta && !quitarImagen)) && <button type="button" onClick={() => {
            setImagen(null);
            setQuitarImagen(true);
            if (selectorArchivo.current) selectorArchivo.current.value = '';
          }}>Quitar imagen</button>}
          <label className="mt-4 flex items-center gap-3"><input type="checkbox" checked={borrador.activo}
            onChange={(evento) => cambiar('activo', evento.target.checked)} /> Publicar en Beneficios</label>
          <div className="club-actions">
            <button type="submit">{ocupado ? 'Guardando…' : 'Guardar comercio'}</button>
            {editado && <button type="button" onClick={() => editar()}>Cancelar edición</button>}
          </div>
        </fieldset>
      </form>
      <aside aria-label="Vista previa del comercio">
        <h2 className="editor-previa-titulo">Vista previa</h2>
        <TarjetaComercio comercio={borrador} previa imagen={imagenTarjeta} />
      </aside>
    </section>
    <AvisoAdmin aviso={aviso} />
    <section className="mt-8" aria-labelledby="titulo-lista-comercios">
      <h2 id="titulo-lista-comercios">Comercios guardados</h2>
      {errorLectura ? <div className="club-actions">
        <p role="alert">{errorLectura}</p><button type="button" onClick={() => {
          setErrorLectura(''); setIntento((valor) => valor + 1);
        }}>Reintentar</button>
      </div> : !lista ? <div role="status" aria-label="Cargando comercios"><div className="club-skeleton h-24" /></div>
        : !lista.length ? <p>Todavía no hay comercios cargados.</p> : <ul className="grid gap-3">
          {lista.map((comercio) => <li key={comercio.id} className="editor-comercio-fila">
            <div><strong>{comercio.nombre}</strong><p>{comercio.rubro} · {comercio.activo ? 'Activo' : 'Inactivo'}</p></div>
            <div className="editor-comercio-acciones">
              <Link href={'/admin/canjes?comercio='+comercio.id}>Reglas y canjes</Link>
              <button type="button" disabled={ocupado || preparando} onClick={() => { setAviso(null); editar(comercio); }}
                aria-label={'Editar ' + comercio.nombre}>Editar</button>
              <button type="button" disabled={ocupado || preparando || editado?.id === comercio.id} onClick={() => void ejecutar(async () => {
                setConfirmando('');
                const fila = await cambiarEstadoComercio(comercio);
                actualizar(fila);
                return fila.activo ? 'Comercio activado.' : 'Comercio desactivado.';
              })} aria-label={(comercio.activo ? 'Desactivar ' : 'Activar ') + comercio.nombre}>{comercio.activo ? 'Desactivar' : 'Activar'}</button>
              <button type="button" disabled={ocupado || preparando || editado?.id === comercio.id}
                onClick={() => setConfirmando(comercio.id)} aria-label={'Eliminar ' + comercio.nombre}>Eliminar</button>
            </div>
            {confirmando === comercio.id && <div className="editor-comercio-confirmar" role="group" aria-label={'Confirmar borrado de ' + comercio.nombre}>
              <p>¿Querés eliminar «{comercio.nombre}» y su imagen? Esta acción es definitiva.</p>
              <div className="club-actions">
                <button type="button" disabled={ocupado} onClick={() => void ejecutar(async () => {
                  const imagenLimpia = await eliminarComercio(comercio);
                  setLista((actual) => actual?.filter(({ id }) => id !== comercio.id));
                  setConfirmando('');
                  return imagenLimpia ? 'Comercio eliminado.' : 'Comercio eliminado. La imagen quedó en Storage.';
                })}>Confirmar eliminación</button>
                <button type="button" disabled={ocupado} onClick={() => setConfirmando('')}>Cancelar</button>
              </div>
            </div>}
          </li>)}
        </ul>}
    </section>
  </>;
}

export default function AdminComerciosPage() {
  const { estado, reintentar } = useAccesoComision('comercios');
  return <main className="club-screen">
    <section className="club-panel comercios-panel" aria-labelledby="titulo-admin-comercios">
      <div className="flex flex-wrap justify-between gap-x-5">
        <Link href="/admin">← Administración</Link><Link href="/beneficios">Ver beneficios ↗</Link>
      </div>
      <h1 id="titulo-admin-comercios">Administrar comercios</h1>
      {estado === 'comision' && <><AdminNav activa="comercios" /><EditorComercios /></>}
      {estado === 'verificando' && <div role="status" aria-label="Verificando el acceso de comisión"><div className="club-skeleton h-36" /></div>}
      {estado === 'error' && <div className="club-actions"><p role="alert">No pudimos verificar la sesión con Supabase.</p>
        <button type="button" onClick={reintentar}>Reintentar</button></div>}
    </section>
  </main>;
}
