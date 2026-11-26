import { supabase } from '@/lib/supabase';

export type SocioPortal = {
  nombre: string; apellido: string; dni: string; estado: string;
  cuota_al_dia?: string | null; fecha_deuda?: string | null; foto_url?: string | null;
  socio_racing?: string | null; numero_socio_filial?: string | null; codigo_carnet?: string;
};

export async function buscarSocioPorDni(value: string, codigo: string) {
  const dni = value.replace(/[.\s]/g, '');
  if (!/^\d{7,8}$/.test(dni)) return { tipo: 'dni-invalido' } as const;
  if (!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(codigo.trim())) return { tipo: 'sin-coincidencia' } as const;
  const { data, error } = await supabase.rpc('consultar_portal', { p_dni: dni, p_codigo: codigo.trim() });
  if (error) return { tipo: 'error', mensaje: 'No se pudo consultar el padrón. Volvé a intentar.' } as const;
  if (!data) return { tipo: 'sin-coincidencia' } as const;
  if (data.estado !== 'aprobado') return { tipo: 'pendiente', estado: String(data.estado) } as const;
  return { tipo: 'encontrado', socio: data as SocioPortal } as const;
}
