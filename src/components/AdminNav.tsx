import Link from 'next/link';

const items = [
  { clave: 'padron', href: '/admin#padron', texto: 'Padrón' },
  { clave: 'caja', href: '/admin#caja', texto: 'Caja y avisos' },
  { clave: 'publicaciones', href: '/admin#publicaciones', texto: 'Publicaciones' },
  { clave: 'fixture', href: '/admin/fixture', texto: 'Fixture' },
  { clave: 'posiciones', href: '/admin/fixture?seccion=posiciones', texto: 'Posiciones' },
  { clave: 'comercios', href: '/admin/comercios', texto: 'Comercios' },
  { clave: 'canjes', href: '/admin/canjes', texto: 'Beneficios y canjes' },
] as const;

export function AdminNav({ activa }: { activa?: typeof items[number]['clave'] }) {
  return <nav className="admin-nav" aria-label="Administración de la filial">
    {items.map(({ clave, href, texto }) => <Link key={clave} href={href}
      aria-current={clave === activa ? (clave === 'padron' ? 'location' : 'page') : undefined}>{texto}</Link>)}
  </nav>;
}
