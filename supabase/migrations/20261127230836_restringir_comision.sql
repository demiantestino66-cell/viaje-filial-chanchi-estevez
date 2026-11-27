-- Crear las dos cuentas por Supabase Auth con confirmación automática antes de ejecutar.
begin;

do $$
begin
  if (select count(*) from auth.users
      where lower(email) in ('jonathancorrieri54@gmail.com', 'edicionesdemiantestino@gmail.com')) <> 2
     or (select count(distinct lower(email)) from auth.users
         where email_confirmed_at is not null
           and lower(email) in ('jonathancorrieri54@gmail.com', 'edicionesdemiantestino@gmail.com')) <> 2 then
    raise exception 'Deben existir las dos cuentas de comisión con su correo confirmado';
  end if;
end;
$$;

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'filial_admin' - 'filial_admin_version'
where not coalesce(lower(email) in ('jonathancorrieri54@gmail.com', 'edicionesdemiantestino@gmail.com'), false)
  and (raw_app_meta_data ? 'filial_admin' or raw_app_meta_data ? 'filial_admin_version');

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
  || '{"filial_admin":true,"filial_admin_version":2}'::jsonb
where lower(email) in ('jonathancorrieri54@gmail.com', 'edicionesdemiantestino@gmail.com');

-- La versión invalida los JWT con las atribuciones anteriores a este reemplazo.
create or replace function public.es_comision()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(
    auth.uid() is not null
    and lower(auth.jwt()->>'email') in ('jonathancorrieri54@gmail.com', 'edicionesdemiantestino@gmail.com')
    and auth.jwt()->'app_metadata'->'filial_admin' = 'true'::jsonb
    and auth.jwt()->'app_metadata'->'filial_admin_version' = '2'::jsonb
    and not coalesce(auth.jwt()->>'is_anonymous' = 'true', false),
    false
  );
$$;

commit;
