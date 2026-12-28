'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useIsAdmin } from '@/contexts/AdminContext'
import {
  LayoutDashboard, Home, Layers, Package, ClipboardList, Search,
  Tag, Ruler, Calculator, Toilet, ShieldCheck, Grid3x3, Rows3, Wrench, X, LogIn,
} from 'lucide-react'

type NavItem =
  | { section: string; adminOnly?: boolean }
  | { label: string; href: string; icon: typeof Home; adminOnly?: boolean }

const navItems: NavItem[] = [
  { label: 'Inicio',      href: '/',            icon: Home },
  { label: 'Buscar',      href: '/buscar',      icon: Search },
  { label: 'Dashboard',   href: '/dashboard',   icon: LayoutDashboard, adminOnly: true },
  { section: 'Catálogo' },
  { label: 'Pisos',       href: '/pisos',        icon: Layers },
  { label: 'Mallas',      href: '/mallas',       icon: Grid3x3 },
  { label: 'Cenefas',     href: '/cenefas',      icon: Rows3 },
  { label: 'Baños',       href: '/banos',        icon: Toilet },
  { label: 'Adhesivos',   href: '/complementos', icon: Package },
  { label: 'Valvulería',  href: '/valvuleria',   icon: Wrench },
  { section: 'Gestión', adminOnly: true },
  { label: 'Inventario',  href: '/inventario',  icon: ClipboardList, adminOnly: true },
  { label: 'Marcas',      href: '/marcas',      icon: Tag, adminOnly: true },
  { label: 'Medidas',     href: '/medidas',     icon: Ruler, adminOnly: true },
  { section: 'Herramientas' },
  { label: 'Calculadora', href: '/calculadora', icon: Calculator },
]

interface SidebarProps {
  isOpen: boolean
  onClose: () => void
}

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
  const pathname = usePathname()
  const isAdmin = useIsAdmin()

  const visibleItems = navItems.filter(item => isAdmin || !item.adminOnly)

  return (
    <>
      <div className={`sidebar-overlay ${isOpen ? 'open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Menú principal">
        <div className="sidebar-logo">
          <Link href="/" onClick={onClose} style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
            <Image src="/logo-256.webp" alt="" width={36} height={36} className="sidebar-logo-mark" />
            <div className="sidebar-logo-text">
              <h1>Pisos y Azulejos</h1>
              <p>de Jalpan</p>
            </div>
          </Link>
          <button className="sidebar-close" onClick={onClose} aria-label="Cerrar menú">
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {visibleItems.map((item, i) => {
            if ('section' in item) {
              return <div key={`s-${i}`} className="sidebar-section-title">{item.section}</div>
            }
            const Icon = item.icon
            const isActive = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`sidebar-link ${isActive ? 'active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={onClose}
              >
                <span className="sidebar-link-icon"><Icon size={17} strokeWidth={isActive ? 2.2 : 1.9} /></span>
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <Link
            href="/admin"
            onClick={onClose}
            className={`sidebar-admin ${isAdmin ? 'is-admin' : 'is-guest'}`}
          >
            <span className="sidebar-admin-icon">
              {isAdmin ? <ShieldCheck size={16} /> : <LogIn size={16} />}
            </span>
            <span>
              {isAdmin ? 'Administrador' : 'Acceso administrador'}
              <small>{isAdmin ? 'Sesión activa' : 'Iniciar sesión'}</small>
            </span>
          </Link>
        </div>
      </aside>
    </>
  )
}
