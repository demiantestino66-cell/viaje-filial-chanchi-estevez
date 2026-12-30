import { createClient } from '@supabase/supabase-js';
import { archivo } from '@/app/galeria/archivo';
import { publicaciones } from '@/app/galeria/publicaciones';

const headers = {
  'Access-Control-Allow-Origin':'https://racing-filial-trelew-chanchi.vercel.app',
  'Cache-Control':'no-store',
};

export async function GET(request:Request) {
  const portada = new URL(request.url).searchParams.get('vista')==='portada';
  // Esta lectura nunca utiliza cookies ni una sesión de comisión.
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  try {
    const nuevas=await publicaciones(db,AbortSignal.timeout(6000),portada ? 4 : undefined);
    const todas=[...nuevas,...archivo];
    return Response.json(portada ? todas.slice(0,4) : todas,{headers});
  } catch {
    // La página estática conserva su archivo si la consulta no está disponible.
    return Response.json({error:'Galería temporalmente sin conexión.'},{status:503,headers});
  }
}
