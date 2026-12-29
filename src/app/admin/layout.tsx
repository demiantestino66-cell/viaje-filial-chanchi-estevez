'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { esComision } from '@/lib/comision.mjs';
import { useSesion } from '@/lib/use-sesion';

export default function Panel({ children }: { children: React.ReactNode }) {
  const usuario = useSesion();
  const router = useRouter();
  const permitido = esComision(usuario);

  useEffect(() => {
    if (usuario !== undefined && !permitido) {
      const path = window.location.pathname;
      const destino = path === '/admin/comercios' ? 'comercios'
        : path === '/admin/fixture' ? (new URLSearchParams(window.location.search).get('seccion') === 'posiciones' ? 'posiciones' : 'fixture')
        : null;
      router.replace(destino ? '/login?destino=' + destino : '/login');
    }
  }, [usuario, permitido, router]);

  return permitido ? <div key={usuario?.id} className="contents">{children}</div> : null;
}
