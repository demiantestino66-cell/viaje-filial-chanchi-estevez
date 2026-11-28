'use client';

import { useEffect, useState } from 'react';

type SolicitudInstalacion = Event & {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export function InstalarFilial() {
  const [solicitud, setSolicitud] = useState<SolicitudInstalacion>();
  const [instalada, setInstalada] = useState(false);
  const [ayuda, setAyuda] = useState(false);

  useEffect(() => {
    function disponible(evento: Event) {
      evento.preventDefault();
      setSolicitud(evento as SolicitudInstalacion);
    }
    function completada() {
      setInstalada(true);
      setSolicitud(undefined);
    }
    window.addEventListener('beforeinstallprompt', disponible);
    window.addEventListener('appinstalled', completada);
    if ('serviceWorker' in navigator && window.isSecureContext) {
      void navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', disponible);
      window.removeEventListener('appinstalled', completada);
    };
  }, []);

  async function instalar() {
    if (!solicitud) { setAyuda((visible) => !visible); return; }
    setSolicitud(undefined);
    try {
      await solicitud.prompt();
      if ((await solicitud.userChoice).outcome === 'accepted') setInstalada(true);
    } catch { setAyuda(true); }
  }

  if (instalada) return null;
  return <div className="instalar-filial">
    <button type="button" aria-expanded={ayuda} onClick={() => void instalar()}>Instalar la app de la filial</button>
    {ayuda && <p className="rounded-lg bg-slate-950/85 p-3 text-sm text-slate-100">
      En iPhone, abrí esta página en Safari y tocá <strong>Compartir → Agregar a pantalla de inicio</strong>.
      En Android, abrí el menú de Chrome y elegí <strong>Instalar app</strong> o <strong>Agregar a pantalla principal</strong>.
    </p>}
  </div>;
}
