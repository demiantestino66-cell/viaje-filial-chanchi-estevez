-- Convenios digitales. El catálogo y la caja de cuotas no se modifican.
begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
create schema filial_canjes;
revoke all on schema filial_canjes from public,anon,authenticated;
grant usage on schema filial_canjes to authenticated;

create table filial_canjes.reglas (
  id uuid primary key default gen_random_uuid(),
  comercio uuid not null references public.comercios(id),
  version int not null check(version>0),
  campana uuid not null,
  desde date not null, hasta date not null check(hasta>=desde),
  activo boolean not null,
  tipo text not null check(tipo in ('Porcentaje','Pesos')),
  valor numeric(12,2) not null check(valor>0 and (tipo='Pesos' or valor<=100)),
  frecuencia text not null check(frecuencia in ('Día','Semana','Mes','Campaña','Sin límite')),
  usos int check(usos between 1 and 999999),
  por_compra numeric(12,2) check(por_compra>0),
  por_mes numeric(12,2) check(por_mes>0),
  cupo int check(cupo>0),
  presupuesto numeric(14,2) check(presupuesto>0),
  condiciones text not null check(length(trim(condiciones)) between 1 and 600),
  autor uuid not null references auth.users(id),
  responsable text not null, creado timestamptz not null default now(),
  unique(comercio,version),
  check ((frecuencia='Sin límite')=(usos is null))
);
create table filial_canjes.pases (
  socio uuid not null references public.socios(id) on delete cascade,
  regla uuid not null references filial_canjes.reglas(id),
  usuario uuid not null, codigo text not null unique, vence timestamptz not null,
  primary key(socio)
);
create table filial_canjes.operaciones (
  id uuid primary key,
  nro bigint generated always as identity unique,
  comercio uuid not null references public.comercios(id),
  local text not null,
  socio uuid not null references public.socios(id),
  titular text not null, numero text,
  regla uuid not null references filial_canjes.reglas(id),
  campana uuid not null,
  revision int not null,
  canal text not null check(canal in ('Carnet','Código')),
  usuario uuid,
  total numeric(12,2) not null,
  elegible numeric(12,2) not null,
  ahorro numeric(12,2) not null check(ahorro>0 and ahorro<=elegible and elegible<=total),
  creado timestamptz not null default clock_timestamp(),
  fecha date not null, vence timestamptz not null,
  operador uuid not null references auth.users(id), responsable text not null,
  ticket text, confirmado timestamptz, cancelado timestamptz,
  pedido timestamptz, solicitante uuid references auth.users(id), pidio text, motivo text,
  anulado timestamptz, revisor uuid references auth.users(id), reviso text,
  check(anulado is null or (confirmado is not null and pedido is not null and revisor<>solicitante)),
  check(confirmado is null or (ticket is not null and cancelado is null))
);
create unique index ticket_comercio on filial_canjes.operaciones(comercio,upper(ticket)) where ticket is not null;
create index consumos_campana on filial_canjes.operaciones(campana,socio,fecha);
create index consumos_socio on filial_canjes.operaciones(socio,fecha desc);
create index consumos_fecha on filial_canjes.operaciones(fecha desc,comercio);
create index consumos_regla on filial_canjes.operaciones(regla);
alter table filial_canjes.reglas enable row level security;
alter table filial_canjes.pases enable row level security;
alter table filial_canjes.operaciones enable row level security;
revoke all on all tables in schema filial_canjes from public,anon,authenticated;
revoke all on all sequences in schema filial_canjes from public,anon,authenticated;

create view filial_canjes.ultimas with (security_invoker=true) as
  select distinct on(comercio) * from filial_canjes.reglas order by comercio,version desc;
revoke all on filial_canjes.ultimas from public,anon,authenticated;

create function filial_canjes.hoy() returns date language sql volatile set search_path='' as $$
  select (clock_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date
$$;
create function filial_canjes.apto(p_id uuid) returns boolean language sql stable set search_path='' as $$
  select exists(select from public.socios s where s.id=p_id and s.estado='aprobado' and s.cuota_al_dia='si'
   and filial_socios_privado.vencida(filial_socios_privado.pendiente(s.id),filial_canjes.hoy()) is null)
$$;
create function filial_canjes.importe(p text) returns numeric language plpgsql immutable set search_path='' as $$
begin
  if nullif(trim(p),'') is null then return null; end if;
  if p !~ '^[0-9]{1,10}([.,][0-9]{1,2})?$' or replace(p,',','.')::numeric<=0 then
    raise exception 'Usá importes positivos con hasta dos decimales.'; end if;
  return replace(p,',','.')::numeric;
end $$;

-- Los períodos se computan por calendario de Trelew. Las reservas sólo apartan saldo.
create function filial_canjes.saldo(r filial_canjes.reglas,p_socio uuid,p_fecha date)
returns jsonb language sql volatile set search_path='' as $$
  with consumos as (
    select * from filial_canjes.operaciones o where o.campana=r.campana and o.anulado is null
      and o.cancelado is null and (o.confirmado is not null or
        (o.vence>clock_timestamp() and o.fecha=p_fecha and o.regla=r.id))
  ), sumas as (
    select count(*) filter (where socio=p_socio and fecha>=case r.frecuencia
      when 'Día' then p_fecha when 'Semana' then date_trunc('week',p_fecha)::date
      when 'Mes' then date_trunc('month',p_fecha)::date else '-infinity'::date end) as usados,
      coalesce(sum(ahorro) filter(where socio=p_socio and fecha>=date_trunc('month',p_fecha)::date),0) as mensual,
      count(*) as globales,coalesce(sum(ahorro),0) as gastado from consumos
  )
  select jsonb_build_object('usados',usados,'mensual',mensual,'disponibles',r.usos-usados,
    'saldo_mes',r.por_mes-mensual,'cupo_libre',r.cupo-globales,'presupuesto_libre',r.presupuesto-gastado) from sumas
$$;

-- Serializar por comercio evita que dos cajas gasten el mismo cupo.
create function filial_canjes.operar(accion text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid(); admin boolean:=public.es_comision();
  c public.comercios%rowtype; s public.socios%rowtype; r filial_canjes.reglas%rowtype;
  o filial_canjes.operaciones%rowtype; pase filial_canjes.pases%rowtype;
  local_id uuid; socio_id uuid; dia date; v_saldo jsonb;
  total_bruto numeric; base numeric; descuento numeric; texto text;
  clave text:=upper(trim(d->>'codigo')); ahora timestamptz; fin timestamptz;
  autor text:=filial_socios_privado.responsable();
begin
  if uid is null or accion is null or (accion<>'codigo' and not admin) then raise insufficient_privilege; end if;
  if accion in ('confirmar','cancelar','solicitar','revertir') then
    select comercio into local_id from filial_canjes.operaciones where id=(d->>'id')::uuid;
  else local_id:=(d->>'comercio')::uuid; end if;
  select * into c from public.comercios where id=local_id for update;
  if not found then raise exception 'No se encontró el comercio o la operación.'; end if;
  select * into r from filial_canjes.ultimas where comercio=c.id;
  dia:=filial_canjes.hoy();
  if accion='guardar' then
    if coalesce(r.version,0) is distinct from (d->>'version')::int then
      raise exception 'El convenio cambió. Actualizá antes de editar.'; end if;
    if exists(select from filial_canjes.operaciones where comercio=c.id and confirmado is null
      and cancelado is null and vence>clock_timestamp()) then
      raise exception 'Hay un descuento en curso. Confirmalo o cancelalo antes de editar.'; end if;
    if (d->>'nueva')::boolean and r.activo and r.hasta>=dia then
      raise exception 'Pausá el convenio antes de comenzar una campaña nueva.'; end if;
    insert into filial_canjes.reglas(comercio,version,campana,desde,hasta,activo,tipo,valor,
      frecuencia,usos,por_compra,por_mes,cupo,presupuesto,condiciones,autor,responsable)
    values(c.id,coalesce(r.version,0)+1,
      case when r.id is null or (d->>'nueva')::boolean then gen_random_uuid() else r.campana end,
      (d->>'desde')::date,(d->>'hasta')::date,(d->>'activo')::boolean,d->>'tipo',
      filial_canjes.importe(d->>'valor'),d->>'frecuencia',nullif(d->>'usos','')::int,
      filial_canjes.importe(d->>'por_compra'),filial_canjes.importe(d->>'por_mes'),
      nullif(d->>'cupo','')::int,filial_canjes.importe(d->>'presupuesto'),trim(d->>'condiciones'),uid,autor);
    return jsonb_build_object('mensaje','Reglas guardadas. Revisá que el comercio también esté activo.');
  end if;
  if accion in ('confirmar','cancelar','solicitar','revertir') then
    select * into strict o from filial_canjes.operaciones where id=(d->>'id')::uuid for update;
    if accion='solicitar' then
      texto:=trim(d->>'motivo');
      if o.confirmado is null or o.pedido is not null or coalesce(length(texto),0) not between 5 and 180
        then raise exception 'Revisá el estado y el motivo de anulación.'; end if;
      update filial_canjes.operaciones set pedido=clock_timestamp(),motivo=texto,solicitante=uid,pidio=autor where id=o.id;
      return jsonb_build_object('mensaje','Solicitud guardada. Debe aprobarla el otro administrador.');
    elsif accion='revertir' then
      if o.pedido is null or o.anulado is not null or o.solicitante=uid then
        raise exception 'Debe aprobar el otro administrador y el pedido debe estar pendiente.'; end if;
      update filial_canjes.operaciones set anulado=clock_timestamp(),revisor=uid,reviso=autor where id=o.id;
      return jsonb_build_object('mensaje','Anulación aprobada. Se restituyó el cupo del período original.');
    elsif accion='cancelar' then
      if o.confirmado is not null then raise exception 'El canje ya está confirmado.'; end if;
      update filial_canjes.operaciones set cancelado=coalesce(cancelado,clock_timestamp()) where id=o.id;
      return jsonb_build_object('mensaje','Reserva liberada. No se registró una compra.');
    end if;
    texto:=upper(trim(d->>'ticket'));
    if coalesce(length(texto),0) not between 1 and 80 then raise exception 'Ingresá el ticket o la referencia de la venta.'; end if;
    if o.confirmado is not null and o.ticket=texto and o.anulado is null then
      return jsonb_build_object('mensaje','Canje '||o.nro||' ya registrado.'); end if;
    if o.confirmado is not null or o.cancelado is not null or o.regla is distinct from r.id or o.revision<>c.revision
      or o.operador<>uid then raise exception 'Revisá el convenio y la autorización original.'; end if;
  end if;
  if r.id is null or not r.activo or not c.activo or dia not between r.desde and r.hasta or c.vigente_hasta<dia then
    raise exception 'El convenio no está vigente.'; end if;

  if accion='codigo' then
    select id into socio_id from public.socios where usuario_id=uid;
  elsif accion='reservar' then
    if (d->>'regla')::uuid is distinct from r.id then raise exception 'El convenio cambió. Actualizá la pantalla.'; end if;
    select socio into socio_id from filial_canjes.pases where codigo=clave and regla=r.id;
    if socio_id is null then
      select id into socio_id from public.socios where codigo_carnet=clave and usuario_id is null;
    end if;
  elsif accion='confirmar' then socio_id:=o.socio;
  else raise exception 'Acción inválida.'; end if;
  select * into s from public.socios where id=socio_id for update;
  if not found or not filial_canjes.apto(s.id) then
    raise exception 'Código inválido, ficha sin aprobar o cuota pendiente. Con cuenta vinculada se requiere código temporal.'; end if;
  ahora:=clock_timestamp();
  if dia<>filial_canjes.hoy() then raise exception 'Cambió el día. Volvé a consultar.'; end if;
  fin:=least(ahora+interval '5 minutes',(dia+1)::timestamp at time zone 'America/Argentina/Buenos_Aires');
  if accion='confirmar' then
    if o.vence<=ahora or o.fecha<>dia or s.usuario_id is distinct from o.usuario then
      raise exception 'La autorización venció o cambió la ficha. Revisá antes de continuar.'; end if;
    begin
      update filial_canjes.operaciones set confirmado=ahora,ticket=texto where id=o.id;
    exception when unique_violation then raise exception 'Ese ticket ya se registró en este comercio.'; end;
    return jsonb_build_object('mensaje','Canje '||o.nro||' confirmado. Ticket '||texto||'.');
  end if;
  if exists(select from filial_canjes.operaciones where comercio=c.id and socio=s.id and confirmado is null
    and cancelado is null and vence>ahora) then
    raise exception 'Ya existe una reserva en curso. Actualizá el registro antes de continuar.';
  end if;
  v_saldo:=filial_canjes.saldo(r,s.id,dia);
  if (v_saldo->>'disponibles')::int<=0 or (v_saldo->>'saldo_mes')::numeric<=0
     or (v_saldo->>'cupo_libre')::int<=0 or (v_saldo->>'presupuesto_libre')::numeric<=0 then
    raise exception 'Se alcanzó un límite de usos o de descuento.'; end if;
  if accion='codigo' then
    if s.usuario_id is distinct from uid then raise insufficient_privilege; end if;
    clave:=upper(left(replace(gen_random_uuid()::text,'-',''),12));
    insert into filial_canjes.pases(socio,regla,usuario,codigo,vence) values(s.id,r.id,uid,clave,fin)
      on conflict(socio) do update set regla=excluded.regla,usuario=excluded.usuario,codigo=excluded.codigo,vence=excluded.vence;
    return jsonb_build_object('codigo',clave,'vence',fin,'local',c.nombre);
  end if;
  if s.usuario_id is not null then
    delete from filial_canjes.pases where socio=s.id and usuario=s.usuario_id and regla=r.id
      and codigo=clave and vence>ahora returning * into pase;
    if not found then raise exception 'El código venció o ya fue utilizado.'; end if;
  elsif s.codigo_carnet is distinct from clave then raise exception 'Revisá el carnet.'; end if;
  total_bruto:=filial_canjes.importe(d->>'total');
  base:=filial_canjes.importe(d->>'elegible');
  if total_bruto is null or base is null or base>total_bruto then raise exception 'Revisá el total y el subtotal incluido.'; end if;
  descuento:=least(case when r.tipo='Porcentaje' then round(base*r.valor/100,2) else r.valor end,
    base,r.por_compra,(v_saldo->>'saldo_mes')::numeric,(v_saldo->>'presupuesto_libre')::numeric);
  if descuento<0.01 then raise exception 'No queda descuento aplicable.'; end if;
  insert into filial_canjes.operaciones(id,comercio,local,socio,titular,numero,regla,campana,revision,canal,usuario,
    total,elegible,ahorro,fecha,vence,operador,responsable)
  values((d->>'id')::uuid,c.id,c.nombre,s.id,concat_ws(' ',s.nombre,s.apellido),s.numero_socio_filial,
    r.id,r.campana,c.revision,case when s.usuario_id is null then 'Carnet' else 'Código' end,s.usuario_id,
    total_bruto,base,descuento,dia,fin,uid,autor) returning * into o;
  return jsonb_build_object('mensaje','Autorización '||o.nro||' preparada. Verificá el titular y el neto antes de cobrar.');
end $$;

-- El historial personal excluye referencias de caja, notas internas e identidades ajenas.
create function filial_canjes.panel(p_admin boolean,p_mes date,p_socio uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); titular_id uuid; locales jsonb; historial jsonb; dia date:=filial_canjes.hoy();
begin
  if uid is null or p_admin is null or (p_admin and not public.es_comision()) then raise insufficient_privilege; end if;
  if not p_admin then
    select id into titular_id from public.socios where usuario_id=uid and estado='aprobado';
    if titular_id is null then raise insufficient_privilege; end if;
  else titular_id:=p_socio; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'nombre',c.nombre,'beneficio',c.beneficio,'activo',c.activo,'hasta',c.vigente_hasta,
    'regla',case when p_admin then to_jsonb(r)-'autor'-'responsable'
      else to_jsonb(r)-'autor'-'responsable'-'presupuesto'-'cupo'-'campana' end,
    'saldo',case when not p_admin and r.id is not null then
      filial_canjes.saldo(row(r.*)::filial_canjes.reglas,titular_id,dia)-'presupuesto_libre'-'cupo_libre' end,
    'vigente',coalesce(c.activo and (c.vigente_hasta is null or c.vigente_hasta>=dia)
       and r.activo and dia between r.desde and r.hasta,false)
  )||case when p_admin then jsonb_build_object('responsable',r.responsable,'versiones',
    (select jsonb_agg(to_jsonb(v)-'autor' order by v.version desc)
      from filial_canjes.reglas v where v.comercio=c.id)) else '{}'::jsonb end order by c.nombre,c.id),'[]'::jsonb)
    into locales from public.comercios c left join filial_canjes.ultimas r on r.comercio=c.id
    where p_admin or (c.activo and (c.vigente_hasta is null or c.vigente_hasta>=dia)
      and r.activo and dia between r.desde and r.hasta);
  select coalesce(jsonb_agg(
    jsonb_build_object('id',o.id,'nro',o.nro,'comercio',o.comercio,'local',o.local,
      'total',o.total,'elegible',o.elegible,'ahorro',o.ahorro,'fecha',o.fecha,'confirmado',o.confirmado,
      'anulado',o.anulado,'vence',o.vence,'version',r.version,'condiciones',r.condiciones)
    ||case when p_admin then jsonb_build_object('socio',o.socio,'nombre',o.titular,'numero',o.numero,
      'responsable',o.responsable,'ticket',o.ticket,'canal',o.canal,'motivo',o.motivo,'pedido',o.pedido,
      'pidio',o.pidio,'reviso',o.reviso,'propia',o.operador=uid,'puede_revertir',o.solicitante<>uid)
      else '{}'::jsonb end order by o.nro desc),'[]'::jsonb)
    into historial from filial_canjes.operaciones o join filial_canjes.reglas r on r.id=o.regla
    where (titular_id is null or o.socio=titular_id) and o.cancelado is null
      and ((o.confirmado is null and o.vence>clock_timestamp()) or
        (o.confirmado is not null and (p_mes is null or
          (o.fecha>=p_mes and o.fecha<p_mes+interval '1 month') or
          (p_admin and o.pedido is not null and o.anulado is null))));
  return jsonb_build_object('comercios',locales,'movimientos',historial,
    'apto',case when not p_admin then filial_canjes.apto(titular_id) end);
end $$;
revoke all on all functions in schema filial_canjes from public,anon,authenticated;
create function public.panel_canjes(p_admin boolean,p_mes date default null,p_socio uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
  select filial_canjes.panel(p_admin,p_mes,p_socio)
$$;
create function public.operar_canje(p_accion text,p_datos jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select filial_canjes.operar(p_accion,p_datos)
$$;
revoke all on function public.panel_canjes(boolean,date,uuid),public.operar_canje(text,jsonb) from public,anon,authenticated;
grant execute on function public.panel_canjes(boolean,date,uuid),public.operar_canje(text,jsonb),
  filial_canjes.panel(boolean,date,uuid),filial_canjes.operar(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
