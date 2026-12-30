begin;
alter table public.galeria_filial add column eliminando boolean not null default false,
  add constraint galeria_baja_oculta check (not eliminando or not activa);
alter table public.novedades_filial add column eliminando boolean not null default false,
  add constraint novedad_baja_oculta check (not eliminando or not activa);
grant update (eliminando), delete on public.galeria_filial to authenticated;
create policy galeria_solo_bajas on public.galeria_filial as restrictive for delete to authenticated
  using (eliminando and not activa and (select public.es_comision()));
create policy novedades_solo_bajas on public.novedades_filial as restrictive for delete to authenticated
  using (eliminando and not activa and (select public.es_comision()));
commit;
