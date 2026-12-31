-- Las fichas sin cobro digital mantienen el estado administrativo anterior.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '18s';

create table filial_socios_privado.cobros (
  id uuid primary key references public.caja_filial(id),
  recibo bigint generated always as identity unique,
  socio uuid not null references public.socios(id),
  titular text not null, numero text,
  desde date not null check (extract(day from desde)=1),
  meses integer not null check (meses between 1 and 12),
  medio text not null check (medio in ('Efectivo','Transferencia','Tarjeta','Otro')),
  referencia text not null check (length(referencia)<=80),
  responsable text not null,
  unique (socio,id)
);
create table filial_socios_privado.anulaciones (
  id uuid primary key references public.caja_filial(id),
  cobro uuid not null unique references filial_socios_privado.cobros(id),
  motivo text not null check (length(trim(motivo)) between 5 and 180),
  responsable text not null
);
-- Sólo esta proyección libera los meses al anular. Los comprobantes quedan intactos.
create table filial_socios_privado.meses_cubiertos (
  socio uuid not null, periodo date not null, cobro uuid not null,
  primary key(socio,periodo),
  foreign key (socio,cobro) references filial_socios_privado.cobros(socio,id)
);
create index cuotas_por_cobro on filial_socios_privado.meses_cubiertos(cobro);
create table filial_socios_privado.inicio_cuotas (
  socio uuid primary key references public.socios(id),
  inicio date not null, anterior text, deuda_anterior date
);
create index if not exists caja_filial_fecha on public.caja_filial(fecha,creado);
alter table filial_socios_privado.cobros enable row level security;
alter table filial_socios_privado.anulaciones enable row level security;
alter table filial_socios_privado.meses_cubiertos enable row level security;
alter table filial_socios_privado.inicio_cuotas enable row level security;
revoke all on filial_socios_privado.cobros,filial_socios_privado.anulaciones,
  filial_socios_privado.meses_cubiertos,filial_socios_privado.inicio_cuotas from public,anon,authenticated;

create function filial_socios_privado.hoy() returns date language sql stable set search_path='' as $$
  select (now() at time zone 'America/Argentina/Buenos_Aires')::date
$$;
-- Incluir todos los meses, aunque haya adelantos posteriores al primer hueco.
create function filial_socios_privado.pendiente(p_socio uuid) returns date
language sql stable set search_path='' as $$
  select min(m)::date
  from filial_socios_privado.inicio_cuotas i
  cross join lateral generate_series(i.inicio::timestamp,
    greatest(i.inicio,filial_socios_privado.hoy(),coalesce(
      (select max(periodo) from filial_socios_privado.meses_cubiertos where socio=i.socio),i.inicio
    ))::timestamp + interval '1 month',interval '1 month') m
  where i.socio=p_socio and not exists(select from filial_socios_privado.meses_cubiertos c
    where c.socio=i.socio and c.periodo=m::date)
$$;
create function filial_socios_privado.vencida(p_mes date,p_hoy date) returns date
language sql immutable set search_path='' as $$
  select case when p_mes+15 <= p_hoy then p_mes+15 end
$$;
create function filial_socios_privado.recalcular(p_socio uuid) returns void
language plpgsql set search_path='' as $$
declare deuda date; estado_cuota text; inicial filial_socios_privado.inicio_cuotas%rowtype;
begin
  perform 1 from public.socios where id=p_socio for update;
  select * into inicial from filial_socios_privado.inicio_cuotas where socio=p_socio;
  if not found then return; end if;
  if not exists(select from filial_socios_privado.meses_cubiertos where socio=p_socio) then
    delete from filial_socios_privado.inicio_cuotas where socio=p_socio;
    deuda:=inicial.deuda_anterior;
    estado_cuota:=inicial.anterior;
  else
    deuda:=filial_socios_privado.vencida(filial_socios_privado.pendiente(p_socio),filial_socios_privado.hoy());
    estado_cuota:=case when deuda is null then 'si' else 'no' end;
  end if;
  update public.socios set cuota_al_dia=estado_cuota,fecha_deuda=deuda
    where id=p_socio and (cuota_al_dia is distinct from estado_cuota or fecha_deuda is distinct from deuda);
end $$;

-- Incluso un panel viejo no puede pisar la cuota calculada al guardar otros datos.
create function filial_socios_privado.proteger_cuota() returns trigger
language plpgsql security definer set search_path='' as $$
declare deuda date;
begin
  if exists(select from filial_socios_privado.inicio_cuotas where socio=old.id) then
    deuda:=filial_socios_privado.vencida(filial_socios_privado.pendiente(old.id),filial_socios_privado.hoy());
    if new.cuota_al_dia is distinct from (case when deuda is null then 'si' else 'no' end)
      or new.fecha_deuda is distinct from deuda then
      raise exception 'La cuota se calcula desde los cobros. Actualizá la ficha.';
    end if;
  end if;
  return new;
end $$;
create trigger cuota_calculada before update of cuota_al_dia,fecha_deuda on public.socios
for each row when (old.cuota_al_dia is distinct from new.cuota_al_dia or old.fecha_deuda is distinct from new.fecha_deuda)
execute function filial_socios_privado.proteger_cuota();

create function filial_socios_privado.responsable() returns text
language sql stable set search_path='' as $$
  select case when lower(auth.jwt()->>'email')='jonathancorrieri54@gmail.com' then 'Jony'
    when lower(auth.jwt()->>'email')='edicionesdemiantestino@gmail.com' then 'Demián'
    else 'Comisión' end
$$;

create function filial_socios_privado.operar_cuota(p_id uuid,p_socio uuid,p_desde date,p_meses int,
 p_unitario numeric,p_fecha date,p_medio text,p_referencia text,p_anular uuid,p_motivo text)
returns bigint language plpgsql security definer set search_path='' as $$
declare
  s public.socios%rowtype;
  c filial_socios_privado.cobros%rowtype;
  mov public.caja_filial%rowtype;
  hoy date:=filial_socios_privado.hoy();
  actual date:=date_trunc('month',hoy)::date;
  inicio date;
  ref text:=trim(coalesce(p_referencia,''));
  motivo text:=trim(coalesce(p_motivo,''));
  total numeric;
  nro bigint;
begin
  if not public.es_comision() then raise insufficient_privilege; end if;
  if p_id is null or p_socio is null then raise exception 'Faltan identificadores'; end if;
  -- Mismo bloqueo para cobros, anulaciones y el control de vencimientos.
  select * into s from public.socios where id=p_socio for update;
  if not found then raise exception 'Ficha inexistente'; end if;
  select * into mov from public.caja_filial where id=p_id;
  if found then
    if mov.operador=auth.uid() then
      if p_anular is null then
        select recibo into nro from filial_socios_privado.cobros
          where id=p_id and socio=p_socio and desde=p_desde and meses=p_meses and medio=p_medio
            and referencia=ref and mov.importe=p_unitario*p_meses and mov.fecha=p_fecha;
      else
        select b.recibo into nro from filial_socios_privado.anulaciones a
          join filial_socios_privado.cobros b on b.id=a.cobro
          where a.id=p_id and a.cobro=p_anular and b.socio=p_socio and a.motivo=trim(p_motivo);
      end if;
      if nro is not null then return nro; end if;
    end if;
    raise exception 'Identificador utilizado. Actualizá el historial.';
  end if;

  if p_anular is null then
    if s.estado is distinct from 'aprobado' then raise exception 'Se requiere una ficha aprobada'; end if;
    if p_desde is null or p_desde < date '1900-01-01' or p_desde > actual + interval '12 months'
       or extract(day from p_desde)<>1 or p_meses is null or p_meses not between 1 and 12
       or p_unitario is null or not (p_unitario>0 and p_unitario*p_meses<=9999999999.99)
       or p_unitario<>round(p_unitario,2) or p_fecha is null or p_fecha not between date '1900-01-01' and hoy
       or p_medio is null or p_medio not in ('Efectivo','Transferencia','Tarjeta','Otro') or length(ref)>80
       then raise exception 'Revisá fecha, meses, importe y medio de pago'; end if;
    if exists(select from filial_socios_privado.meses_cubiertos where socio=p_socio and periodo>=p_desde
          and periodo<p_desde+make_interval(months=>p_meses)) then
      raise exception 'Uno o más meses ya están pagos. Revisá el historial.';
    end if;
    inicio:=least(actual,p_desde,case when s.cuota_al_dia='no' and s.fecha_deuda is not null
      then date_trunc('month',s.fecha_deuda)::date end);
    insert into filial_socios_privado.inicio_cuotas(socio,inicio,anterior,deuda_anterior)
      values(p_socio,inicio,s.cuota_al_dia,s.fecha_deuda)
      on conflict(socio) do update set inicio=least(filial_socios_privado.inicio_cuotas.inicio,excluded.inicio);
    total:=p_unitario*p_meses;
    insert into public.caja_filial(id,fecha,tipo,concepto,importe,operador)
      values(p_id,p_fecha,'Ingreso','Cuotas · '||to_char(p_desde,'MM/YYYY')||' · '||p_meses||' mes(es)',total,auth.uid());
    insert into filial_socios_privado.cobros(id,socio,titular,numero,desde,meses,medio,referencia,responsable)
      values(p_id,p_socio,concat_ws(' ',s.nombre,s.apellido),s.numero_socio_filial,p_desde,p_meses,p_medio,ref,
        filial_socios_privado.responsable()) returning recibo into nro;
    insert into filial_socios_privado.meses_cubiertos(socio,periodo,cobro)
      select p_socio,(p_desde+make_interval(months=>i))::date,p_id from generate_series(0,p_meses-1) i;
  else
    if length(motivo) not between 5 and 180 then raise exception 'Indicá el motivo de la anulación'; end if;
    select * into c from filial_socios_privado.cobros where id=p_anular and socio=p_socio;
    if not found or exists(select from filial_socios_privado.anulaciones where cobro=p_anular) then
      raise exception 'El recibo no está vigente. Actualizá el historial.';
    end if;
    nro:=c.recibo;
    insert into public.caja_filial(id,fecha,tipo,concepto,importe,operador)
      select p_id,hoy,'Egreso','Anulación de cuotas · Recibo '||nro,importe,auth.uid()
      from public.caja_filial where id=p_anular;
    insert into filial_socios_privado.anulaciones(id,cobro,motivo,responsable)
      values(p_id,p_anular,motivo,filial_socios_privado.responsable());
    delete from filial_socios_privado.meses_cubiertos where cobro=p_anular;
  end if;
  perform filial_socios_privado.recalcular(p_socio);
  return nro;
end $$;

-- Sólo la comisión puede consultar referencias, motivos y operadores.
create function filial_socios_privado.historial(p_socio uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare admin boolean:=public.es_comision(); v_titular uuid:=p_socio; salida jsonb;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  if p_socio is null then
    admin:=false;
    select id into v_titular from public.socios where usuario_id=auth.uid() and estado='aprobado';
  elsif not admin then raise insufficient_privilege;
  end if;
  if v_titular is null then return null; end if;
  select jsonb_build_object('cuota_al_dia',s.cuota_al_dia,'fecha_deuda',s.fecha_deuda,
    'inicio',i.inicio,'pendiente',filial_socios_privado.pendiente(v_titular),
    'pagos',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',c.id,'recibo',c.recibo,'titular',c.titular,'numero',c.numero,'fecha',m.fecha,
        'desde',c.desde,'meses',c.meses,'importe',m.importe,'medio',c.medio,'anulado',a.id is not null,
        'fecha_anulacion',x.fecha
      )||case when admin then jsonb_build_object('referencia',c.referencia,'responsable',c.responsable,
        'creado',m.creado,'motivo',a.motivo,'anulo',a.responsable,'anulado_en',x.creado)
        else '{}'::jsonb end order by c.recibo desc)
      from filial_socios_privado.cobros c join public.caja_filial m on m.id=c.id
      left join filial_socios_privado.anulaciones a on a.cobro=c.id
      left join public.caja_filial x on x.id=a.id where c.socio=v_titular
    ),'[]'::jsonb))
    into salida from public.socios s left join filial_socios_privado.inicio_cuotas i on i.socio=s.id
    where s.id=v_titular;
  return salida;
end $$;

-- El resumen original sigue disponible para clientes que todavía no se actualizaron.
create function filial_socios_privado.caja_mes(p_mes date,p_pagina int) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.es_comision() then raise insufficient_privilege; end if;
  if p_mes is null or extract(day from p_mes)<>1 or p_pagina is null or p_pagina<0 then raise exception 'Período inválido'; end if;
  return (
    with movimientos as (
      select m.id,m.fecha,m.creado,m.tipo,m.concepto,m.importe,c.socio,c.titular,c.recibo,c.medio,
        c.desde,c.meses,c.referencia,a.motivo,
        coalesce(a.responsable,c.responsable,case
          when lower(u.email)='jonathancorrieri54@gmail.com' then 'Jony'
          when lower(u.email)='edicionesdemiantestino@gmail.com' then 'Demián'
          else 'Comisión' end) as responsable
      from public.caja_filial m left join filial_socios_privado.anulaciones a on a.id=m.id
        left join filial_socios_privado.cobros c on c.id=coalesce(a.cobro,m.id)
        left join auth.users u on u.id=m.operador
      where m.fecha>=p_mes and m.fecha<p_mes+interval '1 month'
    ), pagina as (select * from movimientos order by fecha desc,creado desc,id limit 50 offset p_pagina::bigint*50)
    select jsonb_build_object('ingresos',coalesce(sum(importe) filter(where tipo='Ingreso'),0),
      'egresos',coalesce(sum(importe) filter(where tipo='Egreso'),0),
      'cuotas',coalesce(sum(importe) filter(where recibo is not null and tipo='Ingreso'),0),
      'anulaciones',coalesce(sum(importe) filter(where recibo is not null and tipo='Egreso'),0),
      'cantidad',count(*),'movimientos',coalesce((select jsonb_agg(to_jsonb(p) order by fecha desc,creado desc,id) from pagina p),'[]'::jsonb))
    from movimientos
  );
end $$;
revoke all on function filial_socios_privado.hoy(),filial_socios_privado.pendiente(uuid),
 filial_socios_privado.vencida(date,date),filial_socios_privado.recalcular(uuid),
 filial_socios_privado.proteger_cuota(),filial_socios_privado.responsable(),
 filial_socios_privado.operar_cuota(uuid,uuid,date,int,numeric,date,text,text,uuid,text),
 filial_socios_privado.historial(uuid),filial_socios_privado.caja_mes(date,int) from public,anon,authenticated;

create function public.cobrar_cuotas(p_id uuid,p_socio uuid,p_desde date,p_meses int,
 p_unitario numeric,p_fecha date,p_medio text,p_referencia text) returns bigint
language sql security invoker set search_path='' as $$
  select filial_socios_privado.operar_cuota(p_id,p_socio,p_desde,p_meses,p_unitario,p_fecha,p_medio,p_referencia,null,null)
$$;
create function public.anular_cuotas(p_id uuid,p_socio uuid,p_anular uuid,p_motivo text) returns bigint
language sql security invoker set search_path='' as $$
  select filial_socios_privado.operar_cuota(p_id,p_socio,null,null,null,null,null,null,p_anular,p_motivo)
$$;
create function public.historial_cuotas(p_socio uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select filial_socios_privado.historial(p_socio)
$$;
create function public.caja_con_cuotas(p_mes date,p_pagina int) returns jsonb
language sql stable security invoker set search_path='' as $$
  select filial_socios_privado.caja_mes(p_mes,p_pagina)
$$;
revoke all on function public.cobrar_cuotas(uuid,uuid,date,int,numeric,date,text,text),
 public.anular_cuotas(uuid,uuid,uuid,text),public.historial_cuotas(uuid),public.caja_con_cuotas(date,int)
 from public,anon,authenticated;
grant execute on function public.cobrar_cuotas(uuid,uuid,date,int,numeric,date,text,text),
 public.anular_cuotas(uuid,uuid,uuid,text),public.historial_cuotas(uuid),public.caja_con_cuotas(date,int),
 filial_socios_privado.operar_cuota(uuid,uuid,date,int,numeric,date,text,text,uuid,text),
 filial_socios_privado.historial(uuid),filial_socios_privado.caja_mes(date,int) to authenticated;

-- 03:00 UTC equivale a medianoche en Trelew. La ejecución diaria recupera un día omitido.
create function filial_socios_privado.vencimientos() returns void
language plpgsql set search_path='' as $$
declare ficha uuid;
begin
  for ficha in select socio from filial_socios_privado.inicio_cuotas order by socio loop
    perform filial_socios_privado.recalcular(ficha);
  end loop;
end $$;
revoke all on function filial_socios_privado.vencimientos() from public,anon,authenticated;
select cron.schedule('filial-vencimiento-cuotas','0 3 * * *','select filial_socios_privado.vencimientos()');

notify pgrst,'reload schema';
commit;
