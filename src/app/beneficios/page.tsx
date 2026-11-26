import Link from 'next/link';
import Beneficios from '@/components/Beneficios';

export default function ConveniosPage() {
  return <main className="club-screen"><div className="mx-auto max-w-5xl"><Link href="/" className="text-sky-200">← Volver a la filial</Link><Beneficios /></div></main>;
}
