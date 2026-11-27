-- Ejecutar el archivo completo en el SQL Editor del proyecto de Supabase.
-- Requiere public.es_comision(), definida en 202611250001_filial.sql.
begin;

create table public.equipos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique check (btrim(nombre) <> ''),
  nombre_corto text not null check (btrim(nombre_corto) <> ''),
  sigla varchar(4) not null check (btrim(sigla) <> ''),
  escudo_url text,
  es_racing boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index equipos_un_racing_idx on public.equipos (es_racing) where es_racing;

create table public.competencias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (btrim(nombre) <> ''),
  temporada integer not null default 2027,
  tipo text not null check (tipo in ('liga', 'copa')),
  activa boolean not null default true,
  orden integer not null default 1,
  unique (temporada, nombre)
);

create table public.partidos (
  id uuid primary key default gen_random_uuid(),
  competencia_id uuid not null references public.competencias (id),
  instancia text not null check (btrim(instancia) <> ''),
  -- Cargar con un desfase explícito, por ejemplo 2027-02-07 19:30:00-03.
  fecha_hora timestamptz not null,
  local_id uuid not null references public.equipos (id),
  visitante_id uuid not null references public.equipos (id),
  goles_local integer check (goles_local >= 0),
  goles_visitante integer check (goles_visitante >= 0),
  estado text not null default 'programado'
    check (estado in ('programado', 'en_vivo', 'finalizado', 'postergado')),
  estadio text,
  transmision text,
  nota_filial text,
  check (local_id <> visitante_id),
  check ((goles_local is null) = (goles_visitante is null)),
  check (estado <> 'finalizado' or (goles_local is not null and goles_visitante is not null))
);

create index partidos_competencia_fecha_idx on public.partidos (competencia_id, fecha_hora);
create index partidos_local_fecha_idx on public.partidos (local_id, fecha_hora);
create index partidos_visitante_fecha_idx on public.partidos (visitante_id, fecha_hora);

create table public.posiciones (
  id uuid primary key default gen_random_uuid(),
  competencia_id uuid not null references public.competencias (id),
  zona text not null default 'Tabla General' check (btrim(zona) <> ''),
  equipo_id uuid not null references public.equipos (id),
  posicion integer not null check (posicion > 0),
  puntos integer not null default 0,
  pj integer not null default 0 check (pj >= 0),
  pg integer not null default 0 check (pg >= 0),
  pe integer not null default 0 check (pe >= 0),
  pp integer not null default 0 check (pp >= 0),
  gf integer not null default 0 check (gf >= 0),
  gc integer not null default 0 check (gc >= 0),
  dif integer generated always as (gf - gc) stored,
  updated_at timestamptz not null default now(),
  unique (competencia_id, zona, equipo_id),
  check (pj = pg + pe + pp)
);

create index posiciones_equipo_idx on public.posiciones (equipo_id);
create index posiciones_competencia_zona_posicion_idx
  on public.posiciones (competencia_id, zona, posicion);

create function public.actualizar_posiciones_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;

revoke all on function public.actualizar_posiciones_updated_at() from public, anon, authenticated;

create trigger posiciones_updated_at
before update on public.posiciones
for each row execute function public.actualizar_posiciones_updated_at();

alter table public.equipos enable row level security;
alter table public.competencias enable row level security;
alter table public.partidos enable row level security;
alter table public.posiciones enable row level security;

revoke all on public.equipos, public.competencias, public.partidos, public.posiciones
  from public, anon, authenticated;
grant select on public.equipos, public.competencias, public.partidos, public.posiciones
  to anon, authenticated;
grant insert, update, delete on public.equipos, public.competencias, public.partidos, public.posiciones
  to authenticated;

create policy fixture_lectura_publica on public.equipos for select to anon, authenticated using (true);
create policy fixture_lectura_publica on public.competencias for select to anon, authenticated using (true);
create policy fixture_lectura_publica on public.partidos for select to anon, authenticated using (true);
create policy fixture_lectura_publica on public.posiciones for select to anon, authenticated using (true);

-- La migración de comisión limita es_comision() a las dos cuentas autorizadas.
create policy fixture_comision on public.equipos for all to authenticated
  using ((select public.es_comision())) with check ((select public.es_comision()));
create policy fixture_comision on public.competencias for all to authenticated
  using ((select public.es_comision())) with check ((select public.es_comision()));
create policy fixture_comision on public.partidos for all to authenticated
  using ((select public.es_comision())) with check ((select public.es_comision()));
create policy fixture_comision on public.posiciones for all to authenticated
  using ((select public.es_comision())) with check ((select public.es_comision()));

-- La URL pública sirve los archivos. El catálogo es de lectura pública.
insert into storage.buckets (id, name, public, allowed_mime_types)
values ('escudos', 'escudos', true, array['image/png'])
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1 from storage.buckets
    where id = 'escudos' and name = 'escudos' and public is true
      and (allowed_mime_types is null or 'image/png' = any (allowed_mime_types))
  ) then
    raise exception 'El bucket escudos existente debe ser público y admitir archivos PNG';
  end if;
end;
$$;

create policy fixture_lectura_escudos on storage.objects for select to anon, authenticated
  using (bucket_id = 'escudos');

-- Limitar las escrituras en escudos aunque existan políticas más amplias en Storage.
create policy fixture_limite_alta_escudos on storage.objects as restrictive for insert to anon, authenticated
  with check (bucket_id is distinct from 'escudos' or (select public.es_comision()));

create policy fixture_limite_edicion_escudos on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id is distinct from 'escudos' or (select public.es_comision()))
  with check (bucket_id is distinct from 'escudos' or (select public.es_comision()));

create policy fixture_limite_baja_escudos on storage.objects as restrictive for delete to anon, authenticated
  using (bucket_id is distinct from 'escudos' or (select public.es_comision()));

create policy fixture_comision_escudos on storage.objects for all to authenticated
  using (bucket_id = 'escudos' and (select public.es_comision()))
  with check (bucket_id = 'escudos' and (select public.es_comision()));

commit;
