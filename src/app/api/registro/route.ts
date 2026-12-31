import { NextResponse } from 'next/server';
import { pedirFoto } from '../pedir-foto';

function fallo(error: string, status = 400) {
  return NextResponse.json({success: false, error}, {status, headers: {'Cache-Control':'no-store'}});
}

export async function POST(request: Request) {
  const vencida = 'Tu sesión venció. Volvé a ingresar para registrar tu ficha.';
  if (!request.headers.has('authorization')) return fallo(vencida, 401);
  if (Number(request.headers.get('content-length')) > 4 * 1024 * 1024 + 8192) {
    return fallo('La foto debe pesar hasta 3 MB.', 413);
  }
  const datos = await request.json().catch(() => null);
  if (!datos || typeof datos.dni !== 'string') return fallo('Revisá los datos de la solicitud.');
  const {nombre, apellido, telefono, localidad, socioRacing, fotoBase64} = datos;
  try {
    const resultado = await pedirFoto(request, {
      accion: 'alta', nombre, apellido, dni: datos.dni.replace(/[.\s]/g,''), telefono, localidad,
      socioRacing: typeof socioRacing === 'string' && socioRacing.trim() || 'No es socio', fotoBase64,
    });
    if (resultado.status === 401) return fallo(vencida, 401);
    if ([413,415].includes(resultado.status)) return fallo('Elegí una foto JPG, PNG o WebP de hasta 3 MB.');
    if (resultado.status === 400) return fallo('Revisá los datos. Si ya tenés ficha, consultá con la comisión.');
    if (resultado.status !== 204) throw new Error();
    return NextResponse.json({success: true}, {headers: {'Cache-Control':'no-store'}});
  } catch {
    return fallo('No pudimos confirmar el alta. Revisá Mi cuenta antes de volver a intentar.', 502);
  }
}
