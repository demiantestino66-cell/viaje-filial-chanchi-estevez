import { useId } from 'react';

const localidades = ['Trelew', 'Rawson', 'Gaiman', 'Dolavon', 'Puerto Madryn'];

export default function CampoLocalidad({ value, onChange }: { value: string; onChange: (valor: string) => void }) {
  const lista = useId();
  return (
    <label className="block text-xs font-semibold text-slate-300">
      Localidad
      <input
        className="mt-1.5 w-full rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white focus:ring-2 focus:ring-sky-500"
        list={lista}
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder="Elegí o escribí tu localidad"
        autoComplete="address-level2"
        maxLength={160}
        required
        pattern={'.*\\S.*'}
      />
      <datalist id={lista}>
        {localidades.map(nombre => <option key={nombre} value={nombre} />)}
      </datalist>
    </label>
  );
}
