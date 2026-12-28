'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { useState, useRef, useEffect, useSyncExternalStore } from 'react'
import { Search, X, Menu, Calculator, ShieldCheck } from 'lucide-react'
import { useIsAdmin } from '@/contexts/AdminContext'

export default function Header({ onMenuToggle }: { onMenuToggle: () => void }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const isAdmin = useIsAdmin()
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const isMac = useSyncExternalStore(
    () => () => {},
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  )

  const [value, setValue] = useState(
    pathname === '/buscar' ? (searchParams.get('q') || '') : ''
  )

  useEffect(() => {
    if (document.activeElement !== inputRef.current) {
      setValue(pathname === '/buscar' ? (searchParams.get('q') || '') : '')
    }
  }, [pathname, searchParams])

  // Atajos: Ctrl/⌘+K o "/" enfocan el buscador desde cualquier página
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault()
        if (inputRef.current) {
          inputRef.current.focus()
          inputRef.current.select()
        } else {
          router.push('/buscar')
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [router])

  const handleChange = (text: string) => {
    setValue(text)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      if (text.trim()) {
        router.replace(`/buscar?q=${encodeURIComponent(text.trim())}`)
      } else {
        router.replace('/buscar')
      }
    }, 300)
  }

  const handleClear = () => {
    setValue('')
    if (debounceRef.current) clearTimeout(debounceRef.current)
    router.replace('/buscar')
    inputRef.current?.focus()
  }

  const isHome = pathname === '/'

  return (
    <header className="header">
      <button className="menu-toggle" onClick={onMenuToggle} aria-label="Abrir menú">
        <Menu size={20} />
      </button>

      {isHome ? (
        <Link href="/" className="header-brand">
          <Image src="/logo-256.webp" alt="" width={30} height={30} />
          Pisos y Azulejos de Jalpan
        </Link>
      ) : (
        <div className="header-search">
          <span className="header-search-icon"><Search size={16} /></span>
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            placeholder="Buscar pisos, baños, adhesivos, SKU..."
            value={value}
            onChange={e => handleChange(e.target.value)}
            aria-label="Buscar en el catálogo"
          />
          {value ? (
            <button onClick={handleClear} className="header-search-clear" aria-label="Limpiar búsqueda">
              <X size={14} />
            </button>
          ) : (
            <span className="header-search-kbd" aria-hidden="true">
              <kbd className="kbd">{isMac ? '⌘' : 'Ctrl'}</kbd><kbd className="kbd">K</kbd>
            </span>
          )}
        </div>
      )}

      <div className="header-actions">
        <Link href="/calculadora" className="header-chip">
          <Calculator size={14} /> Calculadora
        </Link>
        {isAdmin && (
          <Link href="/admin" className="header-chip is-admin">
            <ShieldCheck size={14} /> Admin
          </Link>
        )}
      </div>
    </header>
  )
}
