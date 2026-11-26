begin;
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
