begin;

create table if not exists public.novedades_filial (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(trim(titulo)) between 1 and 140),
  archivo text unique not null check (archivo ~ '^[a-zA-Z0-9_-]+\.(webp|jpg|png|mp4)$'),
  duracion numeric,
  desde timestamptz not null,
  hasta timestamptz not null check (hasta > desde),
  activa boolean not null default true,
  check (case when archivo like '%.mp4' then duracion is not null and duracion > 0 and duracion <= 60 else duracion is null end)
);
alter table public.novedades_filial enable row level security;
revoke all on public.novedades_filial from public, anon, authenticated;
grant select on public.novedades_filial to anon, authenticated;
grant insert,update,delete on public.novedades_filial to authenticated;
drop policy if exists novedades_vigentes on public.novedades_filial;
drop policy if exists novedades_lectura_publica on public.novedades_filial;
create policy novedades_lectura_publica on public.novedades_filial for select to anon, authenticated
using (true);
drop policy if exists novedades_comision on public.novedades_filial;
create policy novedades_comision on public.novedades_filial for all to authenticated
using ((select public.es_comision())) with check ((select public.es_comision()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('novedades-filial','novedades-filial',true,26214400,array['image/jpeg','image/png','image/webp','video/mp4'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists novedades_subir on storage.objects;
drop policy if exists novedades_leer on storage.objects;
drop policy if exists novedades_limpiar on storage.objects;
drop policy if exists novedades_storage_lectura on storage.objects;
create policy novedades_storage_lectura on storage.objects for select to anon, authenticated
using (bucket_id = 'novedades-filial');
drop policy if exists novedades_storage_comision on storage.objects;
create policy novedades_storage_comision on storage.objects for all to authenticated
using (bucket_id = 'novedades-filial' and (select public.es_comision()))
with check (bucket_id = 'novedades-filial' and (select public.es_comision()));

-- Storage comparte la tabla objects con otros buckets.
drop policy if exists novedades_storage_limite_alta on storage.objects;
create policy novedades_storage_limite_alta on storage.objects as restrictive for insert to public
with check (bucket_id is distinct from 'novedades-filial' or (select public.es_comision()));
drop policy if exists novedades_storage_limite_edicion on storage.objects;
create policy novedades_storage_limite_edicion on storage.objects as restrictive for update to public
using (bucket_id is distinct from 'novedades-filial' or (select public.es_comision()))
with check (bucket_id is distinct from 'novedades-filial' or (select public.es_comision()));
drop policy if exists novedades_storage_limite_baja on storage.objects;
create policy novedades_storage_limite_baja on storage.objects as restrictive for delete to public
using (bucket_id is distinct from 'novedades-filial' or (select public.es_comision()));

insert into public.novedades_filial(titulo,archivo,desde,hasta)
select titulo,archivo,'2026-11-26 00:00:00-03'::timestamptz,'2026-12-07 18:00:00-03'::timestamptz
from (values
  ('Musculosa celeste · Redes','campania-celeste-redes.webp'),
  ('Musculosa celeste · Vertical','campania-celeste-vertical.webp'),
  ('Musculosa azul marino · Redes','campania-azul-redes.webp'),
  ('Musculosa azul marino · Vertical','campania-azul-vertical.webp')
) as campania(titulo,archivo) on conflict (archivo) do nothing;
commit;
