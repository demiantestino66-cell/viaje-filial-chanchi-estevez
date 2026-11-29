begin;

delete from public.novedades_filial
where archivo in (
  'campania-azul-redes.webp',
  'campania-celeste-redes.webp'
);

commit;
