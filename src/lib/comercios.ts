import { supabase } from '@/lib/supabase';

export const RUBROS_COMERCIOS = ['Gastronomía', 'Indumentaria', 'Servicios', 'Salud y bienestar', 'Deportes', 'Turismo', 'Otros'];

export type Comercio = {
  id: string;
  nombre: string;
  rubro: string;
  beneficio: string;
  destacado: string | null;
  direccion: string | null;
  localidad: string;
  provincia: string;
  whatsapp: string | null;
  instagram: string | null;
  mapa_url: string | null;
  imagen_ruta: string | null;
  condiciones: string | null;
  vigente_hasta: string | null;
  orden: number;
  activo: boolean;
  revision: number;
};

type DatosComercio = Omit<Comercio, 'id' | 'revision' | 'imagen_ruta'>;

export type BorradorComercio = {
  [Campo in keyof DatosComercio]: Campo extends 'activo' ? boolean : string;
};

const campos = 'id,nombre,rubro,beneficio,destacado,direccion,localidad,provincia,whatsapp,instagram,mapa_url,imagen_ruta,condiciones,vigente_hasta,orden,activo,revision';
const bucket = 'comercios';
const zonaHoraria = 'America/Argentina/Buenos_Aires';

export function nuevoBorrador(comercio?: Comercio): BorradorComercio {
  return {
    nombre: comercio?.nombre ?? '', rubro: comercio?.rubro ?? '', beneficio: comercio?.beneficio ?? '',
    destacado: comercio?.destacado ?? '', direccion: comercio?.direccion ?? '', localidad: comercio?.localidad ?? 'Trelew',
    provincia: comercio?.provincia ?? 'Chubut', whatsapp: comercio?.whatsapp ?? '', instagram: comercio?.instagram ?? '',
    mapa_url: comercio?.mapa_url ?? '', condiciones: comercio?.condiciones ?? '', vigente_hasta: comercio?.vigente_hasta ?? '',
    orden: String(comercio?.orden ?? 1), activo: comercio?.activo ?? false,
  };
}

export function normalizarBusqueda(texto: string) {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-AR').trim();
}

export function numeroWhatsapp(valor: string) {
  if (!/^[+\d().\s-]+$/.test(valor)) return null;
  const digitos = valor.replace(/\D/g, '');
  const numero = !valor.startsWith('+') && digitos.length === 10 ? '549' + digitos : digitos;
  return /^[1-9]\d{7,14}$/.test(numero) ? numero : null;
}

export function usuarioInstagram(valor: string) {
  let usuario = valor.replace(/^@/, '');
  if (usuario.startsWith('https://')) {
    try {
      const url = new URL(usuario);
      if (!['instagram.com', 'www.instagram.com'].includes(url.host) || url.username || url.password) return null;
      usuario = url.pathname.replace(/^\/|\/$/g, '');
    } catch { return null; }
  }
  return /^[a-z\d._]{1,30}$/i.test(usuario) ? usuario : null;
}

export function enlaceGoogleMaps(valor: string) {
  try {
    const url = new URL(valor);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const { host, pathname } = url;
    const dominio = /^(?:www\.)?google\.com(?:\.ar)?$/.test(host) && /^\/maps(?:\/|$)/.test(pathname);
    const alternativo = /^(?:maps\.google\.com(?:\.ar)?|maps\.app\.goo\.gl)$/.test(host) ||
      (host === 'goo.gl' && pathname.startsWith('/maps/'));
    return dominio || alternativo ? url.href : null;
  } catch { return null; }
}

function fechaLocal() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zonaHoraria, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts();
  const campo = (tipo: string) => partes.find(({ type }) => type === tipo)?.value;
  return [campo('year'), campo('month'), campo('day')].join('-');
}

function prepararDatos(borrador: BorradorComercio): DatosComercio {
  const texto = (nombre: Exclude<keyof BorradorComercio, 'activo'>) => borrador[nombre].trim();
  const nombre = texto('nombre');
  const rubro = texto('rubro');
  const beneficio = texto('beneficio');
  if (!nombre || !rubro || !beneficio) throw new Error('Completá el nombre, el rubro y la descripción del beneficio.');
  const direccion = texto('direccion');
  const localidad = texto('localidad');
  const provincia = texto('provincia');
  if (!localidad || !provincia) throw new Error('Completá la localidad y la provincia.');
  const whatsapp = numeroWhatsapp(texto('whatsapp'));
  const instagram = usuarioInstagram(texto('instagram'));
  const mapa_url = enlaceGoogleMaps(texto('mapa_url'));
  if (texto('whatsapp') && !whatsapp) throw new Error('Ingresá un WhatsApp con código de país y área, o un celular local de diez dígitos.');
  if (texto('instagram') && !instagram) throw new Error('Ingresá el usuario o el enlace del perfil de Instagram.');
  if (texto('mapa_url') && !mapa_url) throw new Error('El enlace de ubicación debe ser de Google Maps.');
  const orden = Number(texto('orden'));
  if (!Number.isInteger(orden) || orden < 1 || orden > 9999) throw new Error('El orden debe ser un entero entre 1 y 9999.');

  return {
    nombre, rubro, beneficio, direccion: direccion || null, localidad, provincia, whatsapp, instagram, mapa_url,
    destacado: texto('destacado') || null, condiciones: texto('condiciones') || null,
    vigente_hasta: texto('vigente_hasta') || null, activo: borrador.activo, orden,
  };
}

export function urlImagenComercio(ruta: string | null) {
  if (!ruta) return null;
  return supabase.storage.from(bucket).getPublicUrl(ruta).data.publicUrl;
}

export async function leerComercios(administrar: boolean, signal: AbortSignal) {
  const filas: Comercio[] = [];
  const pagina = 100;
  for (let inicio = 0; ; inicio += pagina) {
    let consulta = supabase.from('comercios').select(campos).order('orden').order('nombre').order('id');
    if (!administrar) consulta = consulta.eq('activo', true).or('vigente_hasta.is.null,vigente_hasta.gte.' + fechaLocal());
    const { data, error } = await consulta.range(inicio, inicio + pagina - 1).abortSignal(signal)
      .overrideTypes<Comercio[], { merge: false }>();
    if (error) throw new Error('No pudimos cargar los comercios.');
    filas.push(...data);
    if (data.length < pagina) return filas;
  }
}

export async function prepararImagenComercio(archivo: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type) || archivo.size < 1) {
    throw new Error('Elegí una imagen JPG, PNG o WebP.');
  }
  if (archivo.size > 12 * 1024 * 1024) throw new Error('Elegí una imagen de hasta 12 MB.');
  const url = URL.createObjectURL(archivo);
  const imagen = new Image();
  try {
    imagen.src = url;
    await imagen.decode().catch(() => { throw new Error('No pudimos abrir esa imagen. Probá con otro archivo.'); });
    const proporcion = Math.min(1, 1200 / Math.max(imagen.naturalWidth, imagen.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(imagen.naturalWidth * proporcion));
    canvas.height = Math.max(1, Math.round(imagen.naturalHeight * proporcion));
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('No pudimos preparar la imagen en este navegador.');
    contexto.drawImage(imagen, 0, 0, canvas.width, canvas.height);
    const salida = await new Promise<Blob | null>((resolver) => canvas.toBlob(resolver, 'image/webp', 0.84));
    if (!salida || salida.size > 2 * 1024 * 1024) throw new Error('La imagen final supera los 2 MB. Elegí una más liviana.');
    return salida;
  } finally { URL.revokeObjectURL(url); }
}

async function quitarImagen(ruta: string | null) {
  if (!ruta) return true;
  const { error } = await supabase.storage.from(bucket).remove([ruta]);
  return !error;
}

export async function guardarComercio(id: string, borrador: BorradorComercio, anterior: Comercio | undefined,
  imagen: Blob | null, quitarActual: boolean) {
  const cambios = prepararDatos(borrador);
  const previa = anterior?.imagen_ruta ?? null;
  let ruta = quitarActual ? null : previa;
  let subida: string | null = null;
  if (imagen) {
    subida = id + '/' + crypto.randomUUID() + (imagen.type === 'image/webp' ? '.webp' : '.png');
    const { error } = await supabase.storage.from(bucket).upload(subida, imagen, { cacheControl: '86400', upsert: false });
    if (error) {
      await quitarImagen(subida).catch(() => false);
      throw new Error('No se pudo subir la imagen. Revisá la conexión y volvé a intentar.');
    }
    ruta = subida;
  }
  const tabla = supabase.from('comercios');
  const payload = { ...cambios, imagen_ruta: ruta };
  const consulta = anterior ? tabla.update(payload).eq('id', id).eq('revision', anterior.revision) : tabla.insert({ id, ...payload });
  const resultado = await consulta.select(campos).maybeSingle().overrideTypes<Comercio | null, { merge: false }>();
  let guardado = resultado.data;
  if (!guardado) {
    const actual = await supabase.from('comercios').select(campos).eq('id', id).maybeSingle()
      .overrideTypes<Comercio | null, { merge: false }>();
    if (!actual.error && actual.data?.imagen_ruta !== subida) await quitarImagen(subida).catch(() => false);
    if (!actual.data || !Object.entries(cambios).every(([campo, valor]) => actual.data?.[campo as keyof DatosComercio] === valor)
      || (actual.data.imagen_ruta !== ruta && (anterior || !imagen || !actual.data.imagen_ruta))) {
      throw new Error(resultado.error
        ? 'No pudimos confirmar el guardado. Recargá el listado antes de volver a intentar.'
        : 'Este comercio cambió mientras lo editabas. Recargá el listado y abrilo de nuevo.');
    }
    guardado = actual.data;
  }
  const imagenLimpia = !previa || previa === guardado.imagen_ruta || await quitarImagen(previa).catch(() => false);
  return { comercio: guardado, imagenLimpia };
}

export async function cambiarEstadoComercio(comercio: Comercio) {
  const { data, error } = await supabase.from('comercios').update({ activo: !comercio.activo })
    .eq('id', comercio.id).eq('revision', comercio.revision).select(campos).maybeSingle()
    .overrideTypes<Comercio | null, { merge: false }>();
  if (error || !data) throw new Error('No pudimos actualizar el estado. Recargá el listado y volvé a intentar.');
  return data;
}

export async function eliminarComercio(comercio: Comercio) {
  const { data, error } = await supabase.from('comercios').delete().eq('id', comercio.id).eq('revision', comercio.revision)
    .select('id').maybeSingle();
  if (error?.code === '23503') throw new Error('Este comercio tiene convenios registrados. Desactivalo para conservar el historial.');
  if (error || !data) throw new Error('No pudimos eliminar el comercio. Recargá el listado y volvé a intentar.');
  return quitarImagen(comercio.imagen_ruta).catch(() => false);
}
