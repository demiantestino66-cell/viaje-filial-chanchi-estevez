'use client';

import { useState, type FormEvent } from 'react';
import { fechaArgentinaParaInput, ESTADOS_PARTIDO, TRAMOS_PARTIDO } from '@/lib/partidos-datos';
import { importarPartidos, type EquipoAdmin } from '@/lib/fixture-admin';
import { ENCABEZADO_PARTIDOS, LIMITE_PARTIDOS_PEGADOS, parsearPartidos, type PartidoPegado } from '@/lib/partidos-pegado';
import { AvisoAdmin, type AvisoFixture } from './ControlesFixtureAdmin';

export function PegadoPartidosAdmin({ competencia, equipos, guardado }: {
  competencia: string; equipos: EquipoAdmin[]; guardado: () => void;
}) {
  const [texto, setTexto] = useState('');
  const [vista, setVista] = useState<PartidoPegado[]>();
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<AvisoFixture | null>(null);

  function previsualizar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    try {
      setVista(parsearPartidos(texto, equipos));
      setAviso(null);
    } catch (error) {
      setVista(undefined);
      setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : 'No pudimos leer el pegado.' });
    }
  }

  async function guardar() {
    if (!vista) return;
    setOcupado(true);
    setAviso(null);
    try {
      const { insertados, omitidos } = await importarPartidos(competencia, vista);
      setAviso({ tipo: 'exito', texto: 'Partidos nuevos: ' + insertados + '. Ya cargados: ' + omitidos + '.' });
      setVista(undefined);
      setTexto('');
      guardado();
    } catch (error) {
      setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : 'No pudimos guardar el lote.' });
    } finally {
      setOcupado(false);
    }
  }

  return <details className="mt-6 rounded-xl border border-sky-300/25 p-3 sm:p-5">
    <summary className="cursor-pointer py-2 font-bold text-sky-200">Cargar partidos en lote</summary>
    <form onSubmit={previsualizar}>
      <label className="grid gap-2">
        Pegado masivo de partidos
        <textarea rows={6} required value={texto} maxLength={600_000} disabled={ocupado}
          placeholder={ENCABEZADO_PARTIDOS} aria-describedby="formato-partidos"
          onChange={(evento) => { setTexto(evento.target.value); setVista(undefined); setAviso(null); }}
          className="w-full rounded-lg border border-slate-500 bg-[#071929] p-3 font-mono text-base text-white" />
      </label>
      <p id="formato-partidos" className="text-sm">
        Pegá la planilla con los encabezados Instancia, Local y Visitante. Acepta tabulaciones, comas o punto y coma.
        Podés agregar Fecha, Hora, Llave y Tramo. Dejá Fecha y Hora vacías si todavía no están confirmadas.
        Se admiten hasta {LIMITE_PARTIDOS_PEGADOS} partidos por lote.
      </p>
      <div className="club-actions"><button type="submit" disabled={ocupado}>Previsualizar partidos</button></div>
    </form>
    <AvisoAdmin aviso={aviso} />
    {vista && <>
      <div className="club-table max-h-96" role="region" aria-label="Vista previa de partidos" tabIndex={0}>
        <table>
          <caption>Vista previa de {vista.length} {vista.length === 1 ? 'partido' : 'partidos'}</caption>
          <thead><tr>{['Instancia', 'Local', 'Visitante', 'Fecha y hora', 'Llave', 'Estado', 'Resultado', 'Nota filial'].map((columna) =>
            <th key={columna} scope="col">{columna}</th>)}</tr></thead>
          <tbody>{vista.map(({ datos, local, visitante }, indice) => <tr key={indice}>
            <td>{datos.instancia}</td><td>{local}</td><td>{visitante}</td>
            <td>{datos.fecha_hora ? fechaArgentinaParaInput(datos.fecha_hora).replace('T', ' ') : datos.fecha_estimada ?? 'Por confirmar'}</td>
            <td>{datos.llave ?? '—'}{datos.tramo && ' · ' + TRAMOS_PARTIDO[datos.tramo]}</td>
            <td>{ESTADOS_PARTIDO[datos.estado]}</td>
            <td>{datos.goles_local === null ? '—' : datos.goles_local + '–' + datos.goles_visitante}</td>
            <td className="max-w-56 whitespace-normal!">{datos.nota_filial ?? '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="text-sm">Los partidos que ya coinciden por instancia, equipos, llave y tramo se omiten. Conservan su marcador y sus datos.</p>
      <div className="club-actions"><button type="button" disabled={ocupado} onClick={() => void guardar()}>
        {ocupado ? 'Guardando lote…' : 'Guardar lote de partidos'}
      </button></div>
    </>}
  </details>;
}
