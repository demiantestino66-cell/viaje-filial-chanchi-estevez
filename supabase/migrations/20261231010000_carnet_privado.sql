-- Primero desplegar fotos-carnet. La app anterior aún puede enviar altas con sesión.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '15s';

do $$
begin
  if not exists (select from storage.buckets where id='fotos-socios') then
    raise exception 'Falta el depósito de carnets';
  end if;
  if exists (select from storage.objects where bucket_id='fotos-socios')
    or exists (select from public.socios where foto_url <> '/logos/Logo1.png') then
    raise exception 'Revisar fotos existentes antes de migrar';
  end if;
end $$;

update storage.buckets set public=false, file_size_limit=3145728,
  allowed_mime_types=array['image/jpeg','image/png','image/webp']
where id='fotos-socios';

drop policy if exists "Permitir todo fotos-socios pjg538_0" on storage.objects;
drop policy if exists "Permitir todo fotos-socios pjg538_1" on storage.objects;
drop policy if exists "Permitir todo fotos-socios pjg538_2" on storage.objects;
drop policy if exists "Permitir todo fotos-socios pjg538_3" on storage.objects;
drop policy if exists filial_subir_foto on storage.objects;
create policy carnet_lectura_privada on storage.objects as restrictive for select to public
  using (bucket_id is distinct from 'fotos-socios' or (select public.es_comision()));
create policy carnet_sin_reemplazos on storage.objects as restrictive for update to public
  using (bucket_id is distinct from 'fotos-socios')
  with check (bucket_id is distinct from 'fotos-socios');
create policy carnet_alta_temporal on storage.objects for insert to authenticated
  with check (bucket_id='fotos-socios' and (select auth.uid()) is not null
    and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpe?g|png|webp)$');

-- Una solicitud sin cuenta ya no es parte del formulario de la filial.
revoke execute on function public.solicitar_carnet(text,text,text,text,text,text,text) from public,anon,authenticated;

-- La función de borde verifica el usuario en Auth y genera la ruta aleatoria.
-- Se conserva el formato de referencia de foto_url para la baja segura existente.
create function public.alta_carnet_privado(p_usuario uuid,p_nombre text,p_apellido text,p_dni text,
  p_telefono text,p_localidad text,p_racing text,p_foto text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_usuario is null or p_dni is null or p_dni !~ '^[0-9]{7,8}$' or p_foto is null then
    raise exception 'Solicitud inválida';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_dni));
  if exists(select from public.socios where usuario_id=p_usuario and regexp_replace(dni::text,'[^0-9]','','g')=p_dni)
    then return false; end if;
  if exists(select from public.socios where usuario_id=p_usuario or regexp_replace(dni::text,'[^0-9]','','g')=p_dni)
    then raise exception 'Consultá con la comisión'; end if;
  perform public.solicitar_carnet(p_nombre,p_apellido,p_dni,p_telefono,p_localidad,p_racing,p_foto);
  update public.socios set usuario_id=p_usuario where dni::text=p_dni and usuario_id is null and foto_url=p_foto;
  if not found then raise exception 'Solicitud incompleta'; end if;
  return true;
end $$;
revoke all on function public.alta_carnet_privado(uuid,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.alta_carnet_privado(uuid,text,text,text,text,text,text,text) to service_role;
notify pgrst,'reload schema';
commit;
