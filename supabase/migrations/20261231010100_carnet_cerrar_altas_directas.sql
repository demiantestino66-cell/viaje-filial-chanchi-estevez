-- Aplicar tras verificar la nueva app. Las altas de socios pasan por fotos-carnet.
begin;
set local lock_timeout = '3s';
drop policy carnet_alta_temporal on storage.objects;
create policy carnet_alta_comision on storage.objects for insert to authenticated
  with check (bucket_id='fotos-socios' and (select public.es_comision()));
create policy carnet_limite_alta on storage.objects as restrictive for insert to public
  with check (bucket_id is distinct from 'fotos-socios' or (
    (select public.es_comision()) and
    name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpe?g|png|webp)$'));
revoke execute on function public.solicitud_con_cuenta(text,text,text,text,text,text,text) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
