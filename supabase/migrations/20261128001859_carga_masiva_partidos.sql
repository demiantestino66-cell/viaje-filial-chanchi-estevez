begin;

alter table public.partidos
  alter column fecha_hora drop not null,
  add column fecha_estimada date,
  add column llave text check (char_length(btrim(llave)) between 1 and 80),
  add column tramo text check (tramo is null or (tramo in ('unico', 'ida', 'vuelta') and llave is not null)),
  add column revision integer not null default 0 check (revision >= 0),
  add column dia_fixture date generated always as (
    coalesce((fecha_hora at time zone 'America/Argentina/Buenos_Aires')::date, fecha_estimada)
  ) stored,
  add column orden_instancia integer generated always as (
    substring(lower(instancia) from '^[[:space:]]*(?:fecha|jornada|ronda)[[:space:]]+([0-9]{1,4})(?:[^0-9]|$)')::integer
  ) stored,
  add constraint partidos_un_tipo_fecha check (fecha_hora is null or fecha_estimada is null);

create index partidos_competencia_dia_idx
  on public.partidos (competencia_id, dia_fixture, fecha_hora, orden_instancia, id);

create trigger partidos_revision
before update on public.partidos
for each row execute function public.incrementar_revision_editor();

create function public.importar_partidos_fixture(p_competencia uuid, p_partidos jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  cantidad integer;
  nuevos integer;
begin
  if not public.es_comision() then
    raise insufficient_privilege using message = 'Se requiere acceso de comisión.';
  end if;
  if jsonb_typeof(p_partidos) is distinct from 'array' then
    raise exception 'Se requiere una lista de partidos.';
  end if;
  cantidad := jsonb_array_length(p_partidos);
  if cantidad not between 1 and 600 or octet_length(p_partidos::text) > 1200000 then
    raise exception 'El lote debe tener entre 1 y 600 partidos y pesar menos de 1,2 MB.';
  end if;

  -- Serializa las importaciones de la misma competencia para que se pueda reintentar un lote.
  perform pg_advisory_xact_lock(hashtextextended('fixture:' || p_competencia::text, 0));
  perform id from public.competencias
    where id = p_competencia and temporada = 2027 for key share;
  if not found then raise exception 'Elegí una competencia de la temporada 2027.'; end if;

  with lote as (
    select fila.*,
      lower(regexp_replace(btrim(fila.instancia), '[[:space:]]+', ' ', 'g')) as instancia_normalizada,
      lower(regexp_replace(btrim(fila.llave), '[[:space:]]+', ' ', 'g')) as llave_normalizada
    from jsonb_to_recordset(p_partidos) as fila(
      instancia text, fecha_hora timestamptz, fecha_estimada date, local_id uuid, visitante_id uuid,
      llave text, tramo text, estado text, goles_local integer, goles_visitante integer,
      estadio text, transmision text, nota_filial text
    )
  ), unicos as (
    select distinct on (instancia_normalizada, local_id, visitante_id, llave_normalizada, tramo) *
    from lote
    order by instancia_normalizada, local_id, visitante_id, llave_normalizada, tramo, fecha_hora, fecha_estimada
  )
  insert into public.partidos (
    competencia_id, instancia, fecha_hora, fecha_estimada, local_id, visitante_id,
    llave, tramo, estado, goles_local, goles_visitante, estadio, transmision, nota_filial
  )
  select p_competencia, btrim(item.instancia), item.fecha_hora, item.fecha_estimada, item.local_id, item.visitante_id,
    btrim(item.llave), item.tramo, coalesce(item.estado, 'programado'), item.goles_local, item.goles_visitante,
    item.estadio, item.transmision, item.nota_filial
  from unicos item
  where not exists (
    select 1 from public.partidos existente
    where existente.competencia_id = p_competencia and existente.local_id = item.local_id
      and existente.visitante_id = item.visitante_id
      and lower(regexp_replace(btrim(existente.instancia), '[[:space:]]+', ' ', 'g')) = item.instancia_normalizada
      and lower(regexp_replace(btrim(existente.llave), '[[:space:]]+', ' ', 'g')) is not distinct from item.llave_normalizada
      and existente.tramo is not distinct from item.tramo
  );

  get diagnostics nuevos = row_count;
  return jsonb_build_object('insertados', nuevos, 'omitidos', cantidad - nuevos);
end;
$$;

revoke all on function public.importar_partidos_fixture(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.importar_partidos_fixture(uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
