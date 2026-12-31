'use client';

import Link from 'next/link';
import {AdminNav} from '@/components/AdminNav';
import {PanelCanjes} from '@/components/Canjes';
import {useAccesoComision} from '@/lib/acceso-comision';

export default function AdministrarCanjes(){
  const {estado,reintentar}=useAccesoComision('comercios');
  return <main className="club-screen">
    <section className="club-panel">
      <Link href="/admin">← Administración</Link>
      <h1>Beneficios y canjes</h1>
      {estado==='comision'?<>
        <AdminNav activa="canjes"/>
        <p>Los descuentos se aplican en el comercio. Los canjes quedan fuera de la caja de cuotas.</p>
        <PanelCanjes admin/>
        <Link href="/admin/comercios">Administrar comercios →</Link>
      </>:estado==='error'?<button onClick={reintentar}>Reintentar acceso</button>:<p>Verificando el acceso de comisión…</p>}
    </section>
  </main>;
}
