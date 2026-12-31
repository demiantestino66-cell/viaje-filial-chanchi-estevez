export const hoyArg = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Argentina/Buenos_Aires'}).format(new Date());
export const pesos = valor => Number(valor).toLocaleString('es-AR',{style:'currency',currency:'ARS'});
export const fechaCorta = iso => iso.slice(0,10).split('-').reverse().join('/');
export function mesMas(ym, salto) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return '';
  const [anio, mes] = ym.split('-').map(Number);
  return new Date(Date.UTC(anio,mes-1+salto,1)).toISOString().slice(0,7);
}
export function mesesDe(desde, cantidad) {
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 12) return [];
  return Array.from({length:cantidad},(_,i)=>mesMas(desde.slice(0,7),i));
}
export function periodo(desde, cantidad) {
  const lista=mesesDe(desde,cantidad);
  const formato=mes=>mes.split('-').reverse().join('/');
  if (!lista.length || !lista[0]) return 'Elegí un mes';
  return lista.length===1 ? formato(lista[0]) : formato(lista[0])+' a '+formato(lista.at(-1));
}
export function totalCuotas(importe, cantidad) {
  if (!/^\d{1,10}([.,]\d{1,2})?$/.test(importe) || !Number.isInteger(cantidad) || cantidad<1 || cantidad>12) return 0;
  const [entero,decimales='']=importe.split(/[.,]/);
  const total=(Number(entero)*100+Number(decimales.padEnd(2,'0')))*cantidad;
  return total>999999999999 ? 0 : total/100;
}
export function superpuesto(pagos,desde,cantidad) {
  const cubiertos=new Set(pagos.filter(p=>!p.anulado).flatMap(p=>mesesDe(p.desde,p.meses)));
  return mesesDe(desde,cantidad).find(m=>cubiertos.has(m));
}
