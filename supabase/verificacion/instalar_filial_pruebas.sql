-- Solo para racing-filial-trelew-pruebas. Ejecutar completo en SQL Editor.
begin;
set local lock_timeout = '3s';
create table public.socios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null, apellido text not null, dni text not null unique,
  telefono text, localidad text, socio_racing text, numero_socio_filial text,
  estado text not null default 'pendiente', cuota_al_dia text not null default 'no',
  fecha_inscripcion date default current_date, fecha_deuda date, foto_url text,
  created_at timestamptz not null default now()
);
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('fotos-socios','fotos-socios',true,3145728,array['image/jpeg','image/png','image/webp']);


-- 202611250001_filial.sql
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

-- 202611250002_cuenta_y_caja.sql
alter table public.socios add column usuario_id uuid unique references auth.users(id) on delete set null;

-- A new request can only be attached to the signed-in account.
create function public.solicitud_con_cuenta(p_nombre text,p_apellido text,p_dni text,p_telefono text,p_localidad text,p_racing text,p_foto text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Se requiere sesión'; end if;
  perform pg_advisory_xact_lock(hashtext(p_dni));
  if exists(select from public.socios where regexp_replace(dni::text,'[^0-9]','','g')=p_dni) then
    if exists(select from public.socios where usuario_id=auth.uid() and regexp_replace(dni::text,'[^0-9]','','g')=p_dni) then return; end if;
    raise exception 'Consultá tu inscripción con la comisión';
  end if;
  perform public.solicitar_carnet(p_nombre,p_apellido,p_dni,p_telefono,p_localidad,p_racing,p_foto);
  update public.socios set usuario_id=auth.uid() where dni::text=p_dni and usuario_id is null;
end $$;

create function public.vincular_ficha(p_dni text,p_codigo uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  update public.socios set usuario_id=auth.uid() where codigo_portal=p_codigo and
    regexp_replace(dni::text,'[^0-9]','','g')=p_dni and usuario_id is null and auth.uid() is not null;
  if not found then raise exception 'No se pudo vincular la ficha'; end if;
end $$;
create function public.mi_ficha() returns jsonb language sql stable security definer set search_path='' as $$
  select public.consultar_portal(regexp_replace(dni::text,'[^0-9]','','g'),codigo_portal)
  from public.socios where usuario_id=auth.uid()
$$;
revoke all on function public.solicitud_con_cuenta(text,text,text,text,text,text,text),public.vincular_ficha(text,uuid),public.mi_ficha() from public,anon;
grant execute on function public.solicitud_con_cuenta(text,text,text,text,text,text,text),public.vincular_ficha(text,uuid),public.mi_ficha() to authenticated;

create table public.caja_filial(
  id uuid primary key,
  fecha date not null,
  tipo text not null check(tipo in ('Ingreso','Egreso')),
  concepto text not null check(length(trim(concepto)) between 1 and 180),
  importe numeric(12,2) not null check(importe>0 and importe<'Infinity'::numeric),
  operador uuid not null default auth.uid() references auth.users(id),
  creado timestamptz not null default now()
);
create table public.avisos_filial(
  periodo date primary key check(extract(day from periodo)=1),
  mensaje text not null check(length(trim(mensaje)) between 1 and 1200)
);
alter table public.caja_filial enable row level security;
alter table public.avisos_filial enable row level security;
revoke all on public.caja_filial, public.avisos_filial from public,anon,authenticated;
grant select on public.caja_filial to authenticated;
grant insert(id,fecha,tipo,concepto,importe) on public.caja_filial to authenticated;
grant select,insert,update on public.avisos_filial to authenticated;
create policy caja_presidencia on public.caja_filial for all to authenticated using(public.es_comision()) with check(public.es_comision());
create policy avisos_presidencia on public.avisos_filial for all to authenticated using(public.es_comision()) with check(public.es_comision());
create policy avisos_socios on public.avisos_filial for select to authenticated using(public.mi_ficha()->>'estado'='aprobado' and periodo<=current_date);

-- 202611250003_resumen_caja.sql
create function public.resumen_caja(p_mes date) returns jsonb language sql stable security invoker set search_path='' as $$
  with movimientos as (
    select id,fecha,tipo,concepto,importe,creado from public.caja_filial
    where fecha>=p_mes and fecha<p_mes+interval '1 month'
  ), ultimos as (select * from movimientos order by fecha desc,creado desc,id limit 50)
  select jsonb_build_object(
    'ingresos',coalesce(sum(importe) filter(where tipo='Ingreso'),0),
    'egresos',coalesce(sum(importe) filter(where tipo='Egreso'),0),
    'cantidad',count(*),
    'movimientos',coalesce((select jsonb_agg(to_jsonb(u) order by fecha desc,creado desc,id) from ultimos u),'[]'::jsonb)
  ) from movimientos
$$;
revoke all on function public.resumen_caja(date) from public,anon;
grant execute on function public.resumen_caja(date) to authenticated;

-- 202611250004_envios.sql
create table public.envios_filial (
 periodo date references public.avisos_filial(periodo),
 usuario uuid not null,
 lote uuid not null,
 estado text not null default 'en_revision' check(estado in ('en_revision','aceptado','rechazado')),
 creado timestamptz not null default now(),
 primary key(periodo,usuario)
);
alter table public.envios_filial enable row level security;
revoke all on public.envios_filial from public,anon,authenticated;
grant select on public.envios_filial to authenticated;
create policy ver_envios on public.envios_filial for select to authenticated using(public.es_comision());

create function public.preparar_envio(p_mes date,p_lote uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare texto text; destinos jsonb; faltantes bigint;
begin
 if not public.es_comision() then raise exception 'Sin permiso'; end if;
 select mensaje into strict texto from public.avisos_filial where periodo=p_mes and periodo<=current_date for update;
 select count(*) into faltantes from public.socios s left join auth.users u on s.usuario_id=u.id
 where s.estado='aprobado' and (u.email_confirmed_at is null or u.email is null);
 with destinatarios as (
  select u.id,u.email from public.socios s join auth.users u on u.id=s.usuario_id
  where s.estado='aprobado' and u.email_confirmed_at is not null and u.email is not null and not exists
  (select from public.envios_filial e where e.periodo=p_mes and e.usuario=u.id)
  order by u.id limit 50
 ), reservados as (
  insert into public.envios_filial(periodo,usuario,lote)
  select p_mes,id,p_lote from destinatarios on conflict do nothing returning usuario
 )
 select coalesce(jsonb_agg(d.email order by d.id),'[]'::jsonb) into destinos
 from destinatarios d join reservados r on r.usuario=d.id;
 return jsonb_build_object('destinos',destinos,'mensaje',texto,'sin_correo',faltantes,
 'revision',(select count(*) from public.envios_filial where periodo=p_mes and estado<>'aceptado' and lote<>p_lote));
end $$;

create function public.confirmar_envio(p_lote uuid,p_estado text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.es_comision() or p_estado not in ('aceptado','rechazado') then raise exception 'Operación inválida'; end if;
 update public.envios_filial set estado=p_estado where lote=p_lote and estado='en_revision';
end $$;
revoke all on function public.preparar_envio(date,uuid),public.confirmar_envio(uuid,text) from public,anon;
grant execute on function public.preparar_envio(date,uuid),public.confirmar_envio(uuid,text) to authenticated;

commit;
select 'Base de pruebas instalada' as resultado from public.socios having count(*) = 0;
