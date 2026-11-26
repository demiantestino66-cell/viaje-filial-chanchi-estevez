import QRCode from 'qrcode-terminal/vendor/QRCode';

export default function CodigoCarnet({codigo}:{codigo:string}) {
  if (typeof window === 'undefined') return null;
  const qr = new QRCode(-1,0);
  qr.addData(new URL('/validar#'+codigo,window.location.origin).href);
  qr.make();
  const size = qr.modules.length+8;
  const path = qr.modules.flatMap((row,y)=>row.map((on,x)=>on ? `M${x+4} ${y+4}h1v1h-1z` : '')).join('');
  return <svg width="104" height="104" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="QR para que el comercio compruebe la vigencia"><rect width={size} height={size} fill="white"/><path d={path} fill="black"/></svg>;
}
