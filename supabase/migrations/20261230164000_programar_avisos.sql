begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
do $$ begin
 if not exists(select from vault.secrets where name='filial_jwt_anon') then raise exception 'Configurar JWT anon en Vault'; end if;
 perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'filial_aviso_interno');
end $$;
create function filial_push.ejecutar() returns void language plpgsql set search_path='' as $$
begin
 if filial_push.revisar() then
   perform net.http_post(url:='https://dwjrwnwuktkvdggjnjrh.supabase.co/functions/v1/avisos-filial',
     headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||
       (select decrypted_secret from vault.decrypted_secrets where name='filial_jwt_anon'),'x-filial-interno',
       (select decrypted_secret from vault.decrypted_secrets where name='filial_aviso_interno')),
     body:='{}'::jsonb,timeout_milliseconds:=45000);
 end if;
end $$;
select cron.schedule('filial-avisos','* * * * *','select filial_push.ejecutar()');
commit;
