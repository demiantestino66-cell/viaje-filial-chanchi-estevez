begin;

create table public.comercios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(btrim(nombre)) between 1 and 120),
  rubro text not null check (char_length(btrim(rubro)) between 1 and 60),
  beneficio text not null check (char_length(btrim(beneficio)) between 1 and 600),
  destacado text check (char_length(destacado) between 1 and 80),
  direccion text check (char_length(direccion) between 1 and 180),
  localidad text not null default 'Trelew' check (char_length(btrim(localidad)) between 1 and 100),
  provincia text not null default 'Chubut' check (char_length(btrim(provincia)) between 1 and 80),
  whatsapp text check (whatsapp ~ '^[1-9][0-9]{7,14}$'),
  instagram text check (instagram ~ '^[a-zA-Z0-9._]{1,30}$'),
  mapa_url text check (
    char_length(mapa_url) <= 1200 and mapa_url ~
    '^https://((www[.])?google[.]com([.]ar)?/maps([/?#]|$)|maps[.]google[.]com([.]ar)?([/?#]|$)|maps[.]app[.]goo[.]gl/|goo[.]gl/maps/)'
  ),
  imagen_ruta text check (
    imagen_ruta ~ ('^' || id::text || '/[0-9a-f-]{36}[.](webp|png|jpg)$')
  ),
  condiciones text check (char_length(condiciones) between 1 and 600),
  vigente_hasta date,
  orden integer not null default 1 check (orden between 1 and 9999),
  activo boolean not null default false,
  revision integer not null default 0 check (revision >= 0)
);

create index comercios_orden_idx on public.comercios (orden, nombre, id);

create function public.incrementar_revision_editor()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke all on function public.incrementar_revision_editor() from public, anon, authenticated;

create trigger comercios_revision
before update on public.comercios
for each row execute function public.incrementar_revision_editor();

insert into public.comercios (id, nombre, rubro, beneficio, provincia, localidad, activo)
select id, btrim(comercio), 'Otros', btrim(detalle), btrim(provincia), btrim(localidad), activo
from public.beneficios_filial;

alter table public.comercios enable row level security;
revoke all on public.comercios from public, anon, authenticated;
grant select on public.comercios to anon, authenticated;
grant insert, update, delete on public.comercios to authenticated;

create policy comercios_lectura_publica on public.comercios for select to anon, authenticated
using (activo and (vigente_hasta is null or vigente_hasta >= (now() at time zone 'America/Argentina/Buenos_Aires')::date));

create policy comercios_comision on public.comercios for all to authenticated
using ((select public.es_comision())) with check ((select public.es_comision()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comercios', 'comercios', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy comercios_lectura_imagenes on storage.objects for select to anon, authenticated
using (bucket_id = 'comercios');

create policy comercios_comision_imagenes on storage.objects for all to authenticated
using (bucket_id = 'comercios' and (select public.es_comision()))
with check (bucket_id = 'comercios' and (select public.es_comision()));

create policy comercios_limite_subida on storage.objects as restrictive for insert to anon, authenticated
with check (bucket_id is distinct from 'comercios' or (select public.es_comision()));

create policy comercios_limite_edicion on storage.objects as restrictive for update to anon, authenticated
using (bucket_id is distinct from 'comercios' or (select public.es_comision()))
with check (bucket_id is distinct from 'comercios' or (select public.es_comision()));

create policy comercios_limite_borrado on storage.objects as restrictive for delete to anon, authenticated
using (bucket_id is distinct from 'comercios' or (select public.es_comision()));

notify pgrst, 'reload schema';
commit;
