begin;
alter table public.novedades_filial add column tema text not null default 'novedades' check (tema in ('novedades','viajes'));
create schema filial_push;
revoke all on schema filial_push from public, anon, authenticated;

create table filial_push.dispositivos(
 id uuid primary key default gen_random_uuid(), usuario uuid not null references auth.users(id) on delete cascade,
 endpoint text not null unique, claves jsonb not null, temas text[] not null, alta timestamptz not null default now()
);
create index dispositivos_usuario on filial_push.dispositivos(usuario);
create table filial_push.horarios(
 partido uuid primary key, hora timestamptz not null, cambio timestamptz not null default now(), version uuid default gen_random_uuid()
);
create table filial_push.entregas(
 id uuid primary key default gen_random_uuid(), dispositivo uuid references filial_push.dispositivos(id) on delete cascade,
 evento text not null, intentar timestamptz not null default now(), intentos int not null default 0,
 creado timestamptz not null default now(), unique(dispositivo,evento)
);

create function public.preferencias_filial(p_endpoint text,p_claves jsonb default null,p_temas text[] default null)
returns text[] language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Iniciá sesión'; end if;
 if p_temas is null then
   return coalesce((select temas from filial_push.dispositivos where usuario=uid and endpoint=p_endpoint),'{}');
 end if;
 if cardinality(p_temas)=0 then
   delete from filial_push.dispositivos where usuario=uid and endpoint=p_endpoint;
   return '{}';
 end if;
 if not exists(select from public.socios where usuario_id=uid and estado='aprobado') then
   raise exception 'Necesitás una ficha aprobada';
 end if;
 if not (p_temas <@ array['novedades','viajes','horarios','previa']) or cardinality(p_temas)>4
   or length(p_endpoint)>2048 or p_endpoint !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|[a-z0-9-]+[.]notify[.]windows[.]com)/[a-zA-Z0-9_:/?=.%&+-]+$'
   or coalesce(p_claves->>'p256dh','') !~ '^[A-Za-z0-9_-]{87}$'
   or coalesce(p_claves->>'auth','') !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'Suscripción inválida'; end if;
 if (select count(*) from filial_push.dispositivos where usuario=uid and endpoint<>p_endpoint)>=8 then raise exception 'Límite de dispositivos'; end if;
 insert into filial_push.dispositivos as d(usuario,endpoint,claves,temas)
 values(uid,p_endpoint,jsonb_build_object('auth',p_claves->>'auth','p256dh',p_claves->>'p256dh'),p_temas)
 on conflict(endpoint) do update set temas=excluded.temas,claves=excluded.claves where d.usuario=uid;
 if not found then raise exception 'Dispositivo de otra cuenta'; end if;
 return p_temas;
end $$;
revoke all on function public.preferencias_filial(text,jsonb,text[]) from public,anon;
grant execute on function public.preferencias_filial(text,jsonb,text[]) to authenticated;

create view filial_push.partidos as
 select p.id,p.fecha_hora as hora, l.nombre_corto||' vs. '||v.nombre_corto||' · '||
 to_char(p.fecha_hora at time zone 'America/Argentina/Buenos_Aires','DD/MM HH24:MI')||' h (Argentina)' as detalle
 from public.partidos p join public.equipos l on p.local_id=l.id join public.equipos v on p.visitante_id=v.id
 where (l.es_racing or v.es_racing) and p.estado='programado' and p.fecha_hora>now();

create view filial_push.eventos as
 select 'n:'||id as evento,tema,titulo as detalle,desde as inicio,least(hasta,desde+interval '6 hours') as fin
 from public.novedades_filial where activa and desde<=now() and hasta>now() and desde>now()-interval '6 hours'
 union all
 select 'h:'||h.version,'horarios',p.detalle,h.cambio,least(p.hora,h.cambio+interval '1 hour')
 from filial_push.partidos p join filial_push.horarios h on p.id=h.partido and p.hora=h.hora
 where h.cambio>now()-interval '1 hour'
 union all
 select 'p:'||h.version,'previa',p.detalle,p.hora-interval '2 hours',p.hora-interval '105 minutes'
 from filial_push.partidos p join filial_push.horarios h on p.id=h.partido and p.hora=h.hora
 where p.hora<=now()+interval '2 hours' and p.hora>now()+interval '105 minutes' and h.cambio<p.hora-interval '2 hours';

create view filial_push.destinos as
 select d.id,d.endpoint,d.claves,e.* from filial_push.dispositivos d
 join public.socios s on s.usuario_id=d.usuario and s.estado='aprobado'
 join filial_push.eventos e on e.tema=any(d.temas) and d.alta<=e.inicio and e.fin>now();

create function filial_push.revisar() returns boolean language plpgsql set search_path='' as $$
begin
 delete from filial_push.horarios h where not exists(select from filial_push.partidos where id=h.partido);
 insert into filial_push.horarios as h(partido,hora)
 select id,hora from filial_push.partidos
 on conflict(partido) do update set hora=excluded.hora,cambio=now(),version=gen_random_uuid()
 where h.hora<>excluded.hora;
 delete from filial_push.entregas where creado<now()-interval '2 days';
 insert into filial_push.entregas(dispositivo,evento)
 select id,evento from filial_push.destinos on conflict do nothing;
 return exists(select from filial_push.entregas e join filial_push.destinos d on d.id=e.dispositivo and d.evento=e.evento
 where e.intentar<=now() and e.intentos<3);
end $$;

create function public.procesar_push_filial(p_token text,p_resultados jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare salida jsonb;
begin
 if p_token is null or not exists(select from vault.decrypted_secrets where name='filial_aviso_interno' and decrypted_secret=p_token)
 then raise exception 'Sin autorización'; end if;
 if p_resultados is not null then
   delete from filial_push.dispositivos d using filial_push.entregas e
   where d.id=e.dispositivo and p_resultados->>e.id::text='baja';
   update filial_push.entregas set intentar='infinity' where p_resultados->>id::text='listo';
   return '[]';
 end if;
 with lote as (
   select e.id,d.endpoint,d.claves,d.tema,d.detalle,d.evento,d.fin
   from filial_push.entregas e join filial_push.destinos d on e.dispositivo=d.id and d.evento=e.evento
   where e.intentar<=now() and e.intentos<3 order by e.creado limit 40 for update of e skip locked
 ), cambio as (
   update filial_push.entregas e set intentar=now()+interval '4 minutes',intentos=intentos+1 from lote where e.id=lote.id
   returning lote.*
 ) select coalesce(jsonb_agg(cambio),'[]') into salida from cambio;
 return salida;
end $$;
revoke all on function public.procesar_push_filial(text,jsonb) from public,anon,authenticated;
grant execute on function public.procesar_push_filial(text,jsonb) to service_role;
commit;
