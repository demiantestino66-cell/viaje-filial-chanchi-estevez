begin;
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
commit;
