begin;
-- La cuenta de la comisión debe tener app_metadata.filial_admin = true.
create function public.es_comision() returns boolean language sql stable
set search_path = '' as $$
  select coalesce((auth.jwt()->'app_metadata'->'filial_admin') = 'true'::jsonb, false)
$$;

alter table public.socios
  add column codigo_portal uuid not null unique default gen_random_uuid(),
  add column codigo_carnet text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,16));
alter table public.socios enable row level security;
-- Las restricciones también se aplican si ya existen políticas permisivas.
create policy filial_limite_lectura on public.socios as restrictive for select to public using (public.es_comision());
create policy filial_limite_edicion on public.socios as restrictive for update to public using (public.es_comision()) with check (public.es_comision());
create policy filial_limite_baja on public.socios as restrictive for delete to public using (public.es_comision());
create policy filial_limite_alta on public.socios as restrictive for insert to public with check (public.es_comision());
create policy filial_comision on public.socios for all to authenticated using (public.es_comision()) with check (public.es_comision());
revoke all on public.socios from anon, public;
revoke truncate, references, trigger on public.socios from authenticated;
grant select, insert, update, delete on public.socios to authenticated;

create function public.solicitar_carnet(p_nombre text,p_apellido text,p_dni text,p_telefono text,p_localidad text,p_racing text,p_foto text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_dni !~ '^[0-9]{7,8}$' or length(trim(p_nombre)) not between 1 and 100
     or length(trim(p_apellido)) not between 1 and 100 or length(trim(p_localidad)) not between 1 and 160
     or length(trim(p_telefono)) not between 1 and 40 or length(p_racing)>100
     or (p_foto <> '/logos/Logo1.png' and p_foto !~ '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/fotos-socios/[0-9a-f-]+\.(png|jpg|webp)$')
      or p_apellido is null or p_nombre is null or p_localidad is null or p_telefono is null or p_dni is null or p_foto is null then
    raise exception 'Solicitud inválida';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_dni));
  if exists(select from public.socios where regexp_replace(dni::text,'[^0-9]','','g')=p_dni) then return; end if;
  insert into public.socios(nombre,apellido,dni,telefono,localidad,socio_racing,foto_url,estado,cuota_al_dia)
    values(trim(p_nombre),trim(p_apellido),p_dni,p_telefono,p_localidad,p_racing,p_foto,'pendiente','no');
end $$;

create function public.consultar_portal(p_dni text,p_codigo uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select case when estado='aprobado' then jsonb_build_object('estado',estado,'nombre',nombre,'apellido',apellido,'dni',dni::text,
    'cuota_al_dia',cuota_al_dia,'fecha_deuda',fecha_deuda,'foto_url',foto_url,'socio_racing',socio_racing,
    'numero_socio_filial',numero_socio_filial,'codigo_carnet',codigo_carnet)
    else jsonb_build_object('estado',estado) end from public.socios
  where codigo_portal=p_codigo and regexp_replace(dni::text,'[^0-9]','','g')=p_dni
$$;
create function public.validar_carnet(p_codigo text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('habilitado',coalesce(estado='aprobado' and cuota_al_dia='si',false),
    'titular',concat(split_part(trim(nombre),' ',1),' ',left(apellido,1),'.'),
    'terminacion',right(regexp_replace(dni::text,'[^0-9]','','g'),4))
  from public.socios where codigo_carnet=upper(trim(p_codigo))
$$;
revoke all on function public.solicitar_carnet(text,text,text,text,text,text,text), public.consultar_portal(text,uuid), public.validar_carnet(text) from public;
grant execute on function public.solicitar_carnet(text,text,text,text,text,text,text), public.consultar_portal(text,uuid), public.validar_carnet(text) to anon,authenticated;

-- Storage conserva el bucket existente y las fotos de carnets ya emitidos.
create policy filial_subir_foto on storage.objects for insert to anon, authenticated
  with check (bucket_id='fotos-socios' and name ~ '^[0-9a-f-]{36}\.(jpeg|jpg|png|webp)$');

create table public.beneficios_filial (
  id uuid primary key default gen_random_uuid(),
  comercio text not null check(length(trim(comercio)) between 1 and 120),
  provincia text not null check(length(trim(provincia)) between 1 and 80),
  localidad text not null check(length(trim(localidad)) between 1 and 100),
  detalle text not null check(length(trim(detalle)) between 1 and 600),
  activo boolean not null default true
);
alter table public.beneficios_filial enable row level security;
revoke all on public.beneficios_filial from public,anon,authenticated;
grant select on public.beneficios_filial to anon,authenticated;
grant insert,update,delete on public.beneficios_filial to authenticated;
create policy convenios_publicados on public.beneficios_filial for select using(activo);
create policy administrar_convenios on public.beneficios_filial for all to authenticated using(public.es_comision()) with check(public.es_comision());
commit;
