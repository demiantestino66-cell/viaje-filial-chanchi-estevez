'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { esComision } from '@/lib/comision.mjs';
import { supabase } from '@/lib/supabase';

export type DestinoComision = 'fixture' | 'posiciones' | 'comercios';

export function useAccesoComision(destino: DestinoComision) {
  const router = useRouter();
  const [estado, setEstado] = useState<'verificando' | 'comision' | 'error'>('verificando');
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true;
    const login = () => router.replace('/login?destino=' + destino);
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!vigente) return;
      if (error && error.name !== 'AuthSessionMissingError' && error.status !== 401 && error.status !== 403) {
        setEstado('error');
      } else if (esComision(data.user)) {
        setEstado('comision');
      } else login();
    }).catch(() => { if (vigente) setEstado('error'); });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((evento, sesion) => {
      if (vigente && (evento === 'SIGNED_OUT' ||
        (['SIGNED_IN', 'TOKEN_REFRESHED', 'USER_UPDATED'].includes(evento) && !esComision(sesion?.user)))) {
        setEstado('verificando');
        login();
      }
    });
    return () => {
      vigente = false;
      subscription.unsubscribe();
    };
  }, [router, destino, intento]);

  return { estado, reintentar: () => { setEstado('verificando'); setIntento((valor) => valor + 1); } };
}
