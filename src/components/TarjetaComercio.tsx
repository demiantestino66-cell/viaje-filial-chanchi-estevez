'use client';

import Image from 'next/image';
import { useState } from 'react';
import { enlaceGoogleMaps, numeroWhatsapp, usuarioInstagram, type BorradorComercio, type Comercio } from '@/lib/comercios';

type DatosTarjeta = Pick<Comercio | BorradorComercio, 'nombre' | 'rubro' | 'beneficio' | 'destacado' | 'direccion' |
  'localidad' | 'provincia' | 'whatsapp' | 'instagram' | 'mapa_url' | 'condiciones' | 'vigente_hasta'>;

const fecha = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeZone: 'UTC' });

export function TarjetaComercio({ comercio, imagen, previa = false }: { comercio: DatosTarjeta; imagen: string | null; previa?: boolean }) {
  const [imagenFallida, setImagenFallida] = useState<string>();
  const { nombre, rubro, beneficio, destacado, direccion, localidad, provincia, condiciones, vigente_hasta } = comercio;
  const whatsapp = numeroWhatsapp(comercio.whatsapp?.trim() ?? '');
  const instagram = usuarioInstagram(comercio.instagram?.trim() ?? '');
  const mapa = enlaceGoogleMaps(comercio.mapa_url?.trim() ?? '') ?? (direccion?.trim()
    ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([direccion, localidad, provincia, 'Argentina'].join(', '))
    : null);
  const fechaVigente = vigente_hasta ? new Date(vigente_hasta + 'T00:00:00Z') : null;
  return <article className="comercio-tarjeta">
    {imagen && imagen !== imagenFallida ? <Image src={imagen} alt="" width={480} height={270} unoptimized
      className="comercio-imagen" onError={() => setImagenFallida(imagen)} /> : <div className="comercio-sin-imagen" aria-hidden="true">
      <span>{(nombre.trim() || 'FC').slice(0, 2).toUpperCase()}</span>
    </div>}
    <div className="comercio-contenido">
      <div className="comercio-etiquetas">
        {(rubro || previa) && <small>{rubro || 'Rubro'}</small>}
        {destacado && <strong className="comercio-destacado">{destacado}</strong>}
      </div>
      <h3>{nombre || 'Nombre del comercio'}</h3>
      {(localidad || direccion) && <p className="comercio-direccion">{[direccion, localidad, provincia].filter(Boolean).join(' · ')}</p>}
      <p className="comercio-beneficio">{beneficio || 'Descripción del beneficio'}</p>
      {condiciones && <p className="comercio-condiciones">{condiciones}</p>}
      {fechaVigente && !Number.isNaN(fechaVigente.getTime()) && <p className="comercio-condiciones">
        Vigente hasta el <time dateTime={vigente_hasta ?? ''}>{fecha.format(fechaVigente)}</time>
      </p>}
      {(whatsapp || instagram || mapa) && <div className="comercio-enlaces">
        {whatsapp && (previa ? <span>WhatsApp</span> : <a href={'https://wa.me/' + whatsapp} target="_blank" rel="noreferrer">WhatsApp ↗</a>)}
        {instagram && (previa ? <span>Instagram</span> : <a href={'https://www.instagram.com/' + instagram + '/'} target="_blank" rel="noreferrer">Instagram ↗</a>)}
        {mapa && (previa ? <span>Mapa</span> : <a href={mapa} target="_blank" rel="noreferrer">Mapa ↗</a>)}
      </div>}
    </div>
  </article>;
}
