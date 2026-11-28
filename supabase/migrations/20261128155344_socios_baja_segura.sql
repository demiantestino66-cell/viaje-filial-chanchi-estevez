begin;

-- filial_limite_baja y filial_comision ya restringen DELETE en socios.
create schema if not exists filial_socios_privado;
revoke all on schema filial_socios_privado from public, anon, authenticated;
grant usage on schema filial_socios_privado to authenticated;

-- Las relaciones pueden tener su propia RLS. La comisión recibe solo un booleano.
create or replace function filial_socios_privado.socio_tiene_registros(p_socio uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  vinculo record;
  encontrado boolean;
begin
  if not public.es_comision() then
    raise insufficient_privilege using message = 'Solo la comisión puede consultar vínculos del socio';
  end if;

  for vinculo in
    select esquema.nspname, hija.relname,
      string_agg(format('relacionado.%I = socio.%I', columna_hija.attname, columna_padre.attname), ' and ') as columnas
    from pg_catalog.pg_constraint as fk
    join pg_catalog.pg_class as hija on hija.oid = fk.conrelid
    join pg_catalog.pg_namespace as esquema on esquema.oid = hija.relnamespace
    cross join lateral unnest(fk.conkey, fk.confkey) as par(hija, padre)
    join pg_catalog.pg_attribute as columna_hija on columna_hija.attrelid = fk.conrelid and columna_hija.attnum = par.hija
    join pg_catalog.pg_attribute as columna_padre on columna_padre.attrelid = fk.confrelid and columna_padre.attnum = par.padre
    where fk.contype = 'f' and fk.confrelid = 'public.socios'::regclass and fk.conparentid = 0
    group by fk.oid, esquema.nspname, hija.relname
  loop
    execute format(
      'select exists (select from public.socios as socio join %I.%I as relacionado on %s where socio.id = $1)',
      vinculo.nspname, vinculo.relname, vinculo.columnas
    ) into encontrado using p_socio;
    if encontrado then
      return true;
    end if;
  end loop;
  return false;
end;
$$;

revoke all on function filial_socios_privado.socio_tiene_registros(uuid) from public, anon, authenticated;
grant execute on function filial_socios_privado.socio_tiene_registros(uuid) to authenticated;

create or replace function public.consultar_baja_socio(p_socio uuid)
returns table (nombre text, apellido text, dni text, foto_url text, tiene_cuenta boolean, tiene_registros boolean)
language sql
security invoker
set search_path = ''
as $$
  select s.nombre, s.apellido, s.dni::text, s.foto_url,
    s.usuario_id is not null or s.user_id is not null,
    filial_socios_privado.socio_tiene_registros(s.id)
  from public.socios as s
  where s.id = p_socio and (select public.es_comision())
$$;

revoke all on function public.consultar_baja_socio(uuid) from public, anon, authenticated;
grant execute on function public.consultar_baja_socio(uuid) to authenticated;

-- Volver a comprobar al borrar protege las relaciones creadas después de abrir el diálogo.
create or replace function filial_socios_privado.proteger_baja_socio()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if filial_socios_privado.socio_tiene_registros(old.id) then
    raise foreign_key_violation using message = 'El socio tiene registros vinculados';
  end if;
  return old;
end;
$$;

revoke all on function filial_socios_privado.proteger_baja_socio() from public, anon, authenticated;
drop trigger if exists filial_proteger_baja_socio on public.socios;
create trigger filial_proteger_baja_socio before delete on public.socios
for each row when (public.es_comision()) execute function filial_socios_privado.proteger_baja_socio();

-- La API de Storage retira el archivo solo cuando ya no está referenciado.
drop policy if exists filial_fotos_limite_borrado on storage.objects;
create policy filial_fotos_limite_borrado on storage.objects
as restrictive for delete to public
using (bucket_id is distinct from 'fotos-socios' or (select public.es_comision()));

drop policy if exists filial_fotos_comision_leer on storage.objects;
create policy filial_fotos_comision_leer on storage.objects
for select to authenticated
using (bucket_id = 'fotos-socios' and (select public.es_comision()));

drop policy if exists filial_fotos_comision_borrar on storage.objects;
create policy filial_fotos_comision_borrar on storage.objects
for delete to authenticated
using (
  bucket_id = 'fotos-socios'
  and name ~* '^([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|[0-9]+(\.[0-9]+){0,2}-[0-9]+)\.(jpg|jpeg|png|webp)$'
  and not exists (
    select from public.socios as s
    where split_part(split_part(s.foto_url, '?', 1), '#', 1) like '%/fotos-socios/' || objects.name
  )
);

commit;
