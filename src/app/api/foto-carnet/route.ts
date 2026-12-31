import { pedirFoto } from '../pedir-foto';

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const rechazar = () => new Response(null, {status: 403, headers});

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get('content-length')) > 512) return rechazar();
    const {accion, dni, codigo} = await request.json();
    if (accion !== 'portal' && accion !== 'cuenta') return rechazar();
    if (accion === 'cuenta' && !request.headers.has('authorization')) return rechazar();
    const respuesta = await pedirFoto(request, {accion, dni, codigo});
    const tipo = respuesta.headers.get('content-type');
    if (!respuesta.ok || !tipo || !['image/jpeg','image/png','image/webp'].includes(tipo)) return rechazar();
    return new Response(respuesta.body, {headers: {...headers, 'Content-Type': tipo}});
  } catch { return rechazar(); }
}
