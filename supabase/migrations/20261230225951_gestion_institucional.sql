begin;

-- El canal de notificaciones sigue siendo novedades o viajes.
-- Solo cambia la presentación y la agenda de la filial.
alter table public.novedades_filial
  add column es_evento boolean not null default false,
  add column descripcion text check (char_length(descripcion) <= 1000),
  add column fecha_actividad timestamptz,
  add column lugar text check (char_length(lugar) <= 160),
  add column revision integer not null default 0,
  add constraint novedad_evento_valido check (not es_evento or (tema = 'novedades' and fecha_actividad is not null)),
  add constraint novedad_fecha_valida check (fecha_actividad is null or fecha_actividad >= desde);

-- La política de comisión existente permite ver también borradores y vencidas.
alter policy novedades_lectura_publica on public.novedades_filial
  using (activa and not eliminando and desde <= now() and hasta > now());

notify pgrst, 'reload schema';
commit;
