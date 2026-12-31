-- Ensayo transaccional para una base de pruebas con los dos administradores configurados.
-- Se revierten las filas. Las secuencias de numeración pueden avanzar.
begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
do $$
declare
  s uuid:=gen_random_uuid(); otro uuid:=gen_random_uuid(); u uuid:=gen_random_uuid();
  c uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid(); hoy date:=filial_canjes.hoy();
  m uuid:=gen_random_uuid(); m2 uuid:=gen_random_uuid(); mail text:=m::text||'@example.invalid';
  j text; de text; socio text; op text; op2 text; carnet text; config jsonb; pedido jsonb; x jsonb; y jsonb;
  alta jsonb; id_permiso uuid; clave text;
begin
  if has_function_privilege('anon','public.acceso_comercio(text,jsonb)','execute') or
    has_table_privilege('authenticated','filial_canjes.permisos','select') or
    has_table_privilege('authenticated','filial_canjes.vinculos','select') or
    has_function_privilege('authenticated','filial_canjes.correo_verificado(uuid)','execute')
    then raise exception 'Permisos incorrectos'; end if;
  select min(t),max(t) into j,de from (
    select jsonb_build_object('sub',id,'email',email,'app_metadata',raw_app_meta_data,'role','authenticated')::text t
    from auth.users where raw_app_meta_data->>'filial_admin'='true'
  ) a;
  if j is null or de=j then raise exception 'Faltan los dos administradores'; end if;
  insert into auth.users(id,email,email_confirmed_at) values(m,mail,null),(m2,m2::text||'@example.invalid',now()),(u,null,null);
  op:=jsonb_build_object('sub',m,'role','authenticated')::text;
  op2:=jsonb_build_object('sub',m2,'role','authenticated')::text;
  socio:=jsonb_build_object('sub',u,'role','authenticated')::text;
  insert into public.socios(id,usuario_id,nombre,apellido,dni,localidad,telefono,foto_url,estado,cuota_al_dia)
    values(s,u,'Socio','Ensayo','00000002','Trelew','000','/logos/Logo1.png','aprobado','si'),
      (otro,null,'Otra','Prueba','00000003','Trelew','000','/logos/Logo1.png','aprobado','si');
  select codigo_carnet into carnet from public.socios where id=otro;
  insert into public.comercios(id,nombre,rubro,beneficio,activo)
    values(c,'Comercio A','Prueba','Ensayo',true),(c2,'Comercio B','Prueba','Ensayo',true);
  set local role authenticated;
  perform set_config('request.jwt.claims',op,true);
  begin perform public.acceso_comercio('vincular'); raise exception 'Sin confirmar';
  exception when raise_exception then if sqlerrm not like 'Usá una cuenta%' then raise; end if; end;
  reset role;
  update auth.users set email_confirmed_at=now() where id=m;
  set local role authenticated;
  alta:=public.acceso_comercio('vincular')||jsonb_build_object('alias','Caja Uno','comercio',c);
  begin perform public.acceso_comercio('otorgar',alta); raise exception 'Se autoasignó'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',op2,true);
  y:=public.acceso_comercio('vincular')||jsonb_build_object('alias','Caja Dos','comercio',c);
  perform set_config('request.jwt.claims',j,true);
  config:=jsonb_build_object('comercio',c,'version',0,'activo',true,'tipo','Porcentaje','valor','20',
    'desde',hoy,'hasta',hoy+30,'frecuencia','Mes','usos','2','por_compra','600','por_mes','1000',
    'cupo','4','presupuesto','1500','condiciones','Sólo prueba');
  perform public.operar_canje('guardar',config);
  perform public.operar_canje('guardar',config||jsonb_build_object('comercio',c2));
  begin perform public.acceso_comercio('otorgar',alta||'{"correo":"otro@example.invalid"}'); raise exception 'Correo incorrecto';
  exception when raise_exception then if sqlerrm not like 'Revisá el correo%' then raise; end if; end;
  perform public.acceso_comercio('otorgar',alta);
  begin perform public.acceso_comercio('otorgar',alta||jsonb_build_object('comercio',c2)); raise exception 'Código reutilizado';
  exception when raise_exception then if sqlerrm not like 'Revisá el correo%' then raise; end if; end;
  perform public.acceso_comercio('otorgar',y);
  perform set_config('request.jwt.claims',op2,true);
  y:=public.acceso_comercio('vincular')||jsonb_build_object('alias','Caja Dos','comercio',c2);
  reset role;
  update filial_canjes.vinculos set vence=now()-interval '1 minute' where usuario=m2;
  set local role authenticated;
  perform set_config('request.jwt.claims',j,true);
  begin perform public.acceso_comercio('otorgar',y); raise exception 'Vinculación vencida';
  exception when raise_exception then if sqlerrm not like 'Revisá el correo%' then raise; end if; end;
  perform set_config('request.jwt.claims',op,true);
  begin perform public.panel_canjes(true); raise exception 'Vio gestión'; exception when insufficient_privilege then null; end;
  begin perform public.acceso_comercio('permisos',alta); raise exception 'Vio permisos'; exception when insufficient_privilege then null; end;
  begin perform public.operar_canje('guardar',config); raise exception 'Editó'; exception when insufficient_privilege then null; end;
  x:=public.acceso_comercio('panel')->'comercios';
  if jsonb_array_length(x) is distinct from 1 or x->0->>'id'<>c::text or (x#>'{0,regla}') ?| array['presupuesto','cupo'] then raise exception 'Datos del panel'; end if;
  id_permiso:=(x->0->>'permiso')::uuid;
  pedido:=jsonb_build_object('comercio',c,'permiso',id_permiso,'regla',x#>>'{0,regla,id}',
    'codigo',carnet,'total','5000','elegible','4000','id',gen_random_uuid(),'ticket','OP-1');
  begin perform public.operar_canje('reservar',pedido); raise exception 'Aceptó carnet';
  exception when raise_exception then if sqlerrm not like 'Código inválido%' then raise; end if; end;
  perform set_config('request.jwt.claims',socio,true);
  clave:=public.operar_canje('codigo',config)->>'codigo';
  pedido:=pedido||jsonb_build_object('codigo',clave);
  begin perform public.operar_canje('reservar',pedido); raise exception 'Sin permiso'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',op,true);
  begin perform public.operar_canje('reservar',pedido||jsonb_build_object('comercio',c2)); raise exception 'Otro local'; exception when insufficient_privilege then null; end;
  reset role;
  update auth.users set email='nuevo-'||mail where id=m;
  set local role authenticated;
  begin perform public.operar_canje('reservar',pedido); raise exception 'Cambió correo'; exception when insufficient_privilege then null; end;
  reset role;
  update auth.users set email=mail where id=m;
  set local role authenticated;
  perform public.operar_canje('reservar',pedido);
  x:=public.acceso_comercio('panel')#>'{comercios,0,movimientos,0}';
  if x->>'nombre' is distinct from 'Socio E.' or (x->>'ahorro')::numeric<>600 or x ?| array['socio','dni','numero','usuario'] then raise exception 'Reserva'; end if;
  perform set_config('request.jwt.claims',op2,true);
  y:=public.acceso_comercio('panel')#>'{comercios,0}';
  if y->'movimientos'<>'[]'::jsonb then raise exception 'Vio ventas ajenas'; end if;
  begin perform public.operar_canje('confirmar',pedido||jsonb_build_object('permiso',y->>'permiso')); raise exception 'Confirmó otra caja'; exception when insufficient_privilege then null; end;
  begin perform public.operar_canje('cancelar',pedido||jsonb_build_object('permiso',y->>'permiso')); raise exception 'Canceló otra caja'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',op,true);
  perform public.operar_canje('confirmar',pedido);
  perform public.operar_canje('confirmar',pedido);
  x:=public.acceso_comercio('panel')#>'{comercios,0,movimientos,0}';
  if x->>'nombre' is not null or x->>'ticket' is distinct from 'OP-1' then raise exception 'Historial'; end if;
  begin perform public.operar_canje('solicitar',pedido); raise exception 'Anuló'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',socio,true);
  pedido:=pedido||jsonb_build_object('id',gen_random_uuid(),'codigo',public.operar_canje('codigo',config)->>'codigo');
  perform set_config('request.jwt.claims',op,true);
  perform public.operar_canje('reservar',pedido);
  perform set_config('request.jwt.claims',de,true);
  if (public.panel_canjes(true,null,s)#>>'{movimientos,0,responsable}') is distinct from 'Comercio · Caja Uno · '||left(id_permiso::text,8)
    then raise exception 'Responsable'; end if;
  perform public.acceso_comercio('revocar',pedido);
  if jsonb_array_length(public.panel_canjes(true,null,s)->'movimientos')<>1 or
    jsonb_array_length(public.acceso_comercio('permisos',alta))<>2 then raise exception 'Historial tras baja'; end if;
  perform set_config('request.jwt.claims',op,true);
  if public.acceso_comercio('panel')->'comercios'<>'[]'::jsonb then raise exception 'Sigue habilitado'; end if;
  begin perform public.operar_canje('confirmar',pedido); raise exception 'Confirmó tras baja'; exception when insufficient_privilege then null; end;
  reset role;
end $$;

rollback;
