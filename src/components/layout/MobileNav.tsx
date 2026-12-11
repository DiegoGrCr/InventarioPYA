'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Layers, Search, Calculator, LayoutGrid } from 'lucide-react'

const mobileItems = [
  { label: 'Inicio',      href: '/',            icon: Home },
  { label: 'Pisos',       href: '/pisos',       icon: Layers },
  { label: 'Buscar',      href: '/buscar',      icon: Search },
  { label: 'Calcular',    href: '/calculadora', icon: Calculator },
]

// Rutas que viven dentro del menú "Más" (para marcarlo como activo)
const moreRoutes = ['/mallas', '/cenefas', '/banos', '/complementos', '/valvuleria', '/dashboard', '/inventario', '/marcas', '/medidas', '/admin']

export default function MobileNav({ onMenuOpen, menuOpen }: { onMenuOpen: () => void; menuOpen: boolean }) {
  const pathname = usePathname()
  const moreActive = menuOpen || moreRoutes.some(r => pathname.startsWith(r))

  return (
    <nav className="mobile-nav" aria-label="Navegación inferior">
      <div className="mobile-nav-inner">
        {mobileItems.map((item) => {
          const Icon = item.icon
          const isActive = !menuOpen && (item.href === '/' ? pathname === '/' : pathname.startsWith(item.href))
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`mobile-nav-link ${isActive ? 'active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
            >
              <span className="mobile-nav-link-icon"><Icon size={20} strokeWidth={isActive ? 2.3 : 1.9} /></span>
              {item.label}
            </Link>
          )
        })}
        <button
          type="button"
          onClick={onMenuOpen}
          className={`mobile-nav-link ${moreActive ? 'active' : ''}`}
          aria-label="Ver más secciones"
        >
          <span className="mobile-nav-link-icon"><LayoutGrid size={20} strokeWidth={moreActive ? 2.3 : 1.9} /></span>
          Más
        </button>
      </div>
    </nav>
  )
}
