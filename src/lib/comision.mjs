const correosComision = new Set([
  'jonathancorrieri54@gmail.com',
  'edicionesdemiantestino@gmail.com',
]);

/** @param {Pick<import('@supabase/supabase-js').User, 'email' | 'app_metadata' | 'is_anonymous'> | null | undefined} usuario */
export function esComision(usuario) {
  return usuario?.is_anonymous !== true
    && correosComision.has(usuario?.email?.trim().toLowerCase() ?? '')
    && usuario?.app_metadata?.filial_admin === true
    && usuario.app_metadata.filial_admin_version === 2;
}
