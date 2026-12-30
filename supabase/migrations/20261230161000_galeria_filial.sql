begin;

create table public.galeria_filial (
  id uuid primary key default gen_random_uuid(),
  creado timestamptz not null default now(),
  titulo text not null check (length(btrim(titulo)) between 1 and 140),
  categoria text not null check (categoria in ('Somos Filial','Nuestro padrino','Nuestra historia','La Academia','Videos y saludos')),
  archivo text not null unique check (archivo ~ '^galeria-[0-9a-f-]{36}\.(jpg|mp4)$'),
  miniatura text not null unique check (miniatura ~ '^galeria-[0-9a-f-]{36}-mini\.jpg$'),
  duracion numeric,
  activa boolean not null default true,
  check (case when archivo like '%.mp4' then duracion is not null and duracion > 0 and duracion <= 60 else duracion is null end)
);
alter table public.galeria_filial enable row level security;
revoke all on public.galeria_filial from public, anon, authenticated;
grant select on public.galeria_filial to anon, authenticated;
grant insert (titulo, categoria, archivo, miniatura, duracion), update (titulo, categoria, activa)
  on public.galeria_filial to authenticated;

create policy galeria_visible on public.galeria_filial for select to anon, authenticated using (activa);
create policy galeria_comision on public.galeria_filial for all to authenticated
  using ((select public.es_comision())) with check ((select public.es_comision()));
create index galeria_filial_recientes on public.galeria_filial (creado desc, id) where activa;
commit;
