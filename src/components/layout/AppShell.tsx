'use client'

import { useState, useEffect, Suspense } from 'react'
import { usePathname } from 'next/navigation'
import { Search } from 'lucide-react'
import Sidebar from '@/components/layout/Sidebar'
import Header from '@/components/layout/Header'
import MobileNav from '@/components/layout/MobileNav'

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  // Guardamos la ruta en la que se abrió el menú: al navegar a otra página
  // deja de coincidir y el menú se cierra solo.
  const [openedAt, setOpenedAt] = useState<string | null>(null)
  const sidebarOpen = openedAt === pathname
  const setSidebarOpen = (open: boolean) => setOpenedAt(open ? pathname : null)

  // Cierra con Escape y evita que el fondo se desplace mientras está abierto
  useEffect(() => {
    if (!sidebarOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenedAt(null) }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [sidebarOpen])

  return (
    <div className="app-layout">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="app-main">
        <Suspense fallback={
          <header className="header">
            <div className="header-search">
              <span className="header-search-icon"><Search size={16} /></span>
              <input type="text" placeholder="Buscar productos, marcas..." disabled />
            </div>
          </header>
        }>
          <Header onMenuToggle={() => setSidebarOpen(!sidebarOpen)} />
        </Suspense>
        <main className="main-content">
          {children}
        </main>
      </div>
      <MobileNav onMenuOpen={() => setSidebarOpen(true)} menuOpen={sidebarOpen} />
    </div>
  )
}
