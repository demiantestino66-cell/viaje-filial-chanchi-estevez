create function public.resumen_caja(p_mes date) returns jsonb language sql stable security invoker set search_path='' as $$
  with movimientos as (
    select id,fecha,tipo,concepto,importe,creado from public.caja_filial
    where fecha>=p_mes and fecha<p_mes+interval '1 month'
  ), ultimos as (select * from movimientos order by fecha desc,creado desc,id limit 50)
  select jsonb_build_object(
    'ingresos',coalesce(sum(importe) filter(where tipo='Ingreso'),0),
    'egresos',coalesce(sum(importe) filter(where tipo='Egreso'),0),
    'cantidad',count(*),
    'movimientos',coalesce((select jsonb_agg(to_jsonb(u) order by fecha desc,creado desc,id) from ultimos u),'[]'::jsonb)
  ) from movimientos
$$;
revoke all on function public.resumen_caja(date) from public,anon;
grant execute on function public.resumen_caja(date) to authenticated;
