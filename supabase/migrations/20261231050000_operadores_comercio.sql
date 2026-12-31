-- Acceso personal a una o más sucursales, sin modificar roles de Auth.
begin;
set local lock_timeout='3s';
set local statement_timeout='20s';

create table filial_canjes.vinculos (
  usuario uuid primary key references auth.users(id) on delete cascade,
  correo text not null, codigo text not null unique, vence timestamptz not null
);
create table filial_canjes.permisos (
  id uuid primary key default gen_random_uuid(),
  comercio uuid not null references public.comercios(id),
  usuario uuid not null, correo text not null,
  alias_op text not null check(length(alias_op) between 2 and 48),
  alta timestamptz not null default clock_timestamp(), autor uuid not null, otorgo text not null,
  baja timestamptz, revocador uuid, revoco text
);
create unique index permisos_activos on filial_canjes.permisos(usuario,comercio) where baja is null;
create index permisos_local on filial_canjes.permisos(comercio,alta desc);
alter table filial_canjes.operaciones add column permiso uuid references filial_canjes.permisos(id);
create index operaciones_permiso on filial_canjes.operaciones(permiso,nro desc) where permiso is not null;
alter table filial_canjes.vinculos enable row level security;
alter table filial_canjes.permisos enable row level security;
revoke all on filial_canjes.vinculos,filial_canjes.permisos from public,anon,authenticated;

create function filial_canjes.correo_verificado(persona uuid) returns text
language sql stable set search_path='' as $$
  select lower(u.email) from auth.users u where u.id=persona and u.email_confirmed_at is not null
    and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
    and u.email<>'' and not coalesce(u.is_anonymous,false)
$$;
revoke all on function filial_canjes.correo_verificado(uuid) from public,anon,authenticated;

create function filial_canjes.acceso(accion text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid(); correo_actual text; local_id uuid; persona uuid;
  clave text; fin timestamptz; resultado jsonb; dia date:=filial_canjes.hoy();
  comision boolean:=coalesce(public.es_comision(),false);
begin
  if uid is null then raise insufficient_privilege; end if;
  correo_actual:=filial_canjes.correo_verificado(uid);
  if accion='vincular' then
    if comision or correo_actual is null then raise exception 'Usá una cuenta de operador con correo confirmado.'; end if;
    clave:=upper(left(replace(gen_random_uuid()::text,'-',''),12));
    fin:=clock_timestamp()+interval '15 minutes';
    insert into filial_canjes.vinculos(usuario,correo,codigo,vence) values(uid,correo_actual,clave,fin)
      on conflict(usuario) do update set codigo=excluded.codigo,correo=excluded.correo,vence=excluded.vence;
    return jsonb_build_object('codigo',clave,'vence',fin,'correo',correo_actual);
  elsif accion='panel' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',c.id,'nombre',c.nombre,'permiso',p.id,'alias',p.alias_op,
      'vigente',coalesce(r.activo and dia between r.desde and r.hasta,false),
      'regla',case when r.id is not null then jsonb_build_object(
        'id',r.id,'version',r.version,'tipo',r.tipo,'valor',r.valor,'frecuencia',r.frecuencia,
        'usos',r.usos,'desde',r.desde,'hasta',least(c.vigente_hasta,r.hasta),
        'por_compra',r.por_compra,'por_mes',r.por_mes,'condiciones',r.condiciones) end,
      'movimientos',coalesce((
        select jsonb_agg(jsonb_build_object(
          'id',o.id,'nro',o.nro,'local',o.local,'total',o.total,'elegible',o.elegible,'ahorro',o.ahorro,
          'fecha',o.fecha,'vence',o.vence,'confirmado',o.confirmado,'ticket',o.ticket,'anulado',o.anulado,
          'version',v.version,'condiciones',v.condiciones,'propia',true,
          'nombre',case when o.confirmado is null then split_part(trim(s.nombre),' ',1)||' '||left(s.apellido,1)||'.' end
        ) order by o.nro desc)
        from (
          select * from filial_canjes.operaciones where permiso=p.id and operador=uid
            and confirmado is null and cancelado is null and vence>clock_timestamp()
          union all
          (select * from filial_canjes.operaciones where permiso=p.id and operador=uid
            and confirmado is not null order by nro desc limit 20)
        ) o join filial_canjes.reglas v on v.id=o.regla join public.socios s on s.id=o.socio
      ),'[]'::jsonb)
    ) order by c.nombre,c.id),'[]'::jsonb) into resultado
    from filial_canjes.permisos p join public.comercios c on c.id=p.comercio
    left join filial_canjes.ultimas r on r.comercio=c.id
    where p.usuario=uid and p.correo=correo_actual and p.baja is null and c.activo
      and (c.vigente_hasta is null or c.vigente_hasta>=dia);
    return jsonb_build_object('comercios',resultado);
  end if;

  if not comision then raise insufficient_privilege; end if;
  local_id:=(d->>'comercio')::uuid;
  if accion='permisos' then
    select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'alias',p.alias_op,'correo',p.correo,
      'alta',p.alta,'otorgo',p.otorgo,'baja',p.baja,'revoco',p.revoco,
      'verificado',p.correo is not distinct from filial_canjes.correo_verificado(p.usuario))
      order by p.alta desc),'[]'::jsonb) into resultado from filial_canjes.permisos p where p.comercio=local_id;
    return resultado;
  end if;
  perform 1 from public.comercios where id=local_id for update;
  if not found then raise exception 'Revisá el comercio.'; end if;
  if accion='otorgar' then
    delete from filial_canjes.vinculos v where v.codigo=upper(trim(d->>'codigo'))
      and v.correo=lower(trim(d->>'correo')) and v.vence>clock_timestamp()
      and v.correo=filial_canjes.correo_verificado(v.usuario) returning v.usuario into persona;
    if not found then raise exception 'Revisá el correo y el código de vinculación o pedí uno nuevo.'; end if;
    if coalesce(length(trim(d->>'alias')),0) not between 2 and 48 then raise exception 'Revisá el nombre del operador.'; end if;
    begin
      insert into filial_canjes.permisos(comercio,usuario,correo,alias_op,autor,otorgo)
        values(local_id,persona,lower(trim(d->>'correo')),trim(d->>'alias'),uid,filial_socios_privado.responsable());
    exception when unique_violation then raise exception 'Esta cuenta ya tiene acceso al comercio.'; end;
    return jsonb_build_object('mensaje','Acceso otorgado. Pedile al operador que actualice su pantalla.');
  elsif accion='revocar' then
    update filial_canjes.permisos set baja=clock_timestamp(),revocador=uid,revoco=filial_socios_privado.responsable()
      where id=(d->>'permiso')::uuid and comercio=local_id and baja is null;
    if not found then raise exception 'El acceso ya cambió. Actualizá la pantalla.'; end if;
    update filial_canjes.operaciones set cancelado=clock_timestamp()
      where permiso=(d->>'permiso')::uuid and confirmado is null and cancelado is null and vence>clock_timestamp();
    return jsonb_build_object('mensaje','Acceso revocado. Las compras confirmadas se conservan.');
  end if;
  raise insufficient_privilege;
end $$;

create function public.acceso_comercio(p_accion text,p_datos jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select filial_canjes.acceso(p_accion,p_datos)
$$;
revoke all on function public.acceso_comercio(text,jsonb),filial_canjes.acceso(text,jsonb) from public,anon,authenticated;
grant execute on function public.acceso_comercio(text,jsonb),filial_canjes.acceso(text,jsonb) to authenticated;

-- Serializar por comercio evita que dos cajas gasten el mismo cupo.
create or replace function filial_canjes.operar(accion text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid(); admin boolean:=coalesce(public.es_comision(),false);
  permiso_op filial_canjes.permisos%rowtype;
  c public.comercios%rowtype; s public.socios%rowtype; r filial_canjes.reglas%rowtype;
  o filial_canjes.operaciones%rowtype; pase filial_canjes.pases%rowtype;
  local_id uuid; socio_id uuid; dia date; v_saldo jsonb;
  total_bruto numeric; base numeric; descuento numeric; texto text;
  clave text:=upper(trim(d->>'codigo')); ahora timestamptz; fin timestamptz;
  autor text:=filial_socios_privado.responsable();
begin
  if uid is null or accion is null or (accion not in ('codigo','reservar','confirmar','cancelar') and not admin) then raise insufficient_privilege; end if;
  if accion in ('confirmar','cancelar','solicitar','revertir') then
    select comercio into local_id from filial_canjes.operaciones where id=(d->>'id')::uuid;
  else local_id:=(d->>'comercio')::uuid; end if;
  select * into c from public.comercios where id=local_id for update;
  if not found then raise exception 'No se encontró el comercio o la operación.'; end if;
  -- El alta, la baja y cada operación toman el mismo bloqueo de comercio.
  if not admin and accion<>'codigo' then
    select * into permiso_op from filial_canjes.permisos p
      where p.id=(d->>'permiso')::uuid and p.comercio=c.id and p.usuario=uid and p.baja is null
        and p.correo=filial_canjes.correo_verificado(uid);
    if not found or c.activo is not true or c.vigente_hasta<filial_canjes.hoy() then raise insufficient_privilege; end if;
    autor:='Comercio · '||permiso_op.alias_op||' · '||left(permiso_op.id::text,8);
  end if;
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
    if not admin and (o.operador<>uid or o.permiso is distinct from permiso_op.id) then
      raise insufficient_privilege; end if;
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
    if admin and socio_id is null then
      select id into socio_id from public.socios where codigo_carnet=clave and usuario_id is null;
    end if;
  elsif accion='confirmar' then socio_id:=o.socio;
  else raise exception 'Acción inválida.'; end if;
  select * into s from public.socios where id=socio_id for update;
  if not found or not filial_canjes.apto(s.id) or
    (not admin and accion<>'codigo' and (s.usuario_id is null or s.usuario_id=uid)) then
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
    total,elegible,ahorro,fecha,vence,operador,responsable,permiso)
  values((d->>'id')::uuid,c.id,c.nombre,s.id,concat_ws(' ',s.nombre,s.apellido),s.numero_socio_filial,
    r.id,r.campana,c.revision,case when s.usuario_id is null then 'Carnet' else 'Código' end,s.usuario_id,
    total_bruto,base,descuento,dia,fin,uid,autor,permiso_op.id) returning * into o;
  return jsonb_build_object('mensaje','Autorización '||o.nro||' preparada. Verificá el titular y el neto antes de cobrar.');
end $$;

notify pgrst,'reload schema';
commit;
