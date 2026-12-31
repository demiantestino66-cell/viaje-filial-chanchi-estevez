// La función de Supabase vuelve a verificar cada acción con Auth o el código privado.
export async function pedirFoto(request: Request, datos: Record<string, unknown>) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apiKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !apiKey) throw new Error('Configuración incompleta');
  const sesion = request.headers.get('authorization');
  return fetch(url + '/functions/v1/fotos-carnet', {
    method: 'POST',
    headers: {
      apikey: apiKey, 'Content-Type': 'application/json',
      ...(sesion ? {Authorization: sesion} : {}),
    },
    redirect: 'error', cache: 'no-store',
    body: JSON.stringify(datos),
    signal: AbortSignal.timeout(25000),
  });
}
