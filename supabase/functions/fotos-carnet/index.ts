import { crearGestor } from './gestor.mjs';

// La consulta puntual carece de JWT. Cada acción comprueba su propia autorización.
Deno.serve(crearGestor({
  url: Deno.env.get('SUPABASE_URL')!,
  anon: Deno.env.get('SUPABASE_ANON_KEY')!,
  servicio: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
}));
