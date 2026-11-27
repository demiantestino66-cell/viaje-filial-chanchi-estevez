import type { CompetenciaAdmin } from '@/lib/fixture-admin';

export type AvisoFixture = { tipo: 'error' | 'exito'; texto: string };

export function AvisoAdmin({ aviso }: { aviso: AvisoFixture | null }) {
  if (!aviso) return null;
  return <p className={aviso.tipo === 'error' ? 'club-warn' : 'club-ok'} role={aviso.tipo === 'error' ? 'alert' : 'status'}>
    {aviso.texto}
  </p>;
}

export function SelectorCompetenciaAdmin({ competencias, valor, cambiar }: {
  competencias: CompetenciaAdmin[]; valor: string; cambiar: (id: string) => void;
}) {
  return <label className="grid max-w-96 gap-1">
    Competencia
    <select value={valor} onChange={(evento) => cambiar(evento.target.value)}>
      {competencias.map(({ id, nombre, activa }) => <option key={id} value={id}>{nombre}{activa ? '' : ' · Inactiva'}</option>)}
    </select>
  </label>;
}
