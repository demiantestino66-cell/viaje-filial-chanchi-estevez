import type { Metadata } from 'next';
import Link from 'next/link';
import Beneficios from '@/components/Beneficios';

export const metadata: Metadata = {
  title: 'Comercios y beneficios · Filial Trelew',
  description: 'Encontrá los descuentos y beneficios de los comercios adheridos a la Filial Racing Club Trelew.',
};

export default function ConveniosPage() {
  return <main className="club-screen"><div className="mx-auto max-w-6xl"><Link href="/" className="inline-flex min-h-11 items-center text-sky-200">← Volver a la filial</Link><Beneficios /></div></main>;
}
