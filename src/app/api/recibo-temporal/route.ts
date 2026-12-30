import {createClient} from '@supabase/supabase-js';

export async function POST(req:Request) {
  const data=await req.json().catch(()=>null);
  if(!/^[a-f0-9-]{36}$/.test(data?.codigo)||!['control','recibido','visible','aceptado','error'].includes(data?.estado))return new Response(null,{status:400});
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{auth:{persistSession:false}});
  const {error}=await db.rpc('recibo_temporal',{p_codigo:data.codigo,p_estado:data.estado});
  return new Response(null,{status:error?503:204});
}
