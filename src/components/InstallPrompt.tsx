'use client'

import { useEffect, useState } from 'react'
import { Download, X, Share, SquarePlus, Ellipsis, Compass } from 'lucide-react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * android  → el navegador ofrece instalar (beforeinstallprompt): botón "Instalar"
 * ios      → Safari / Chrome / Firefox en iPhone o iPad: pasos manuales
 * ios-inapp→ navegador dentro de otra app (WhatsApp, Instagram, Facebook...):
 *            ahí no se puede instalar, hay que abrir en Safari
 */
type Mode = 'android' | 'ios' | 'ios-inapp'

const DISMISS_KEY = 'pwa-install-dismissed'
const DISMISS_DAYS = 7
// Cuánto esperar antes de volver a mostrarlo si no se descartó explícito
// (ej. se autocerró, o el navegador disparó beforeinstallprompt de nuevo).
const LAST_SHOWN_KEY = 'pwa-install-last-shown'
const COOLDOWN_MS = 30 * 60 * 1000

function detectIOS() {
  const ua = navigator.userAgent
  // iPadOS 13+ se presenta como Mac: se distingue por la pantalla táctil
  const iPadAsMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
  return /iPhone|iPad|iPod/.test(ua) || iPadAsMac
}

function isInAppBrowser() {
  return /FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat|TikTok|musical_ly|GSA\//.test(navigator.userAgent)
}

export default function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [mode, setMode] = useState<Mode | null>(null)
  const [closing, setClosing] = useState(false)

  const dismiss = (permanent: boolean) => {
    setClosing(true)
    setTimeout(() => {
      setMode(null)
      setClosing(false)
      if (permanent) localStorage.setItem(DISMISS_KEY, Date.now().toString())
    }, 220)
  }

  // En Android se cierra solo a los 12s; en iOS se queda (hay que leer los pasos)
  useEffect(() => {
    if (mode !== 'android') return
    const t = setTimeout(() => dismiss(false), 12000)
    return () => clearTimeout(t)
  }, [mode])

  useEffect(() => {
    // Ya instalada como app — no mostrar
    if (window.matchMedia('(display-mode: standalone)').matches) return
    if ((window.navigator as { standalone?: boolean }).standalone) return

    const dismissed = localStorage.getItem(DISMISS_KEY)
    if (dismissed && Date.now() - parseInt(dismissed) < DISMISS_DAYS * 86400000) return

    const lastShown = localStorage.getItem(LAST_SHOWN_KEY)
    if (lastShown && Date.now() - parseInt(lastShown) < COOLDOWN_MS) return

    const show = (m: Mode) => {
      localStorage.setItem(LAST_SHOWN_KEY, Date.now().toString())
      setMode(m)
    }

    if (detectIOS()) {
      // iOS no tiene beforeinstallprompt: mostramos los pasos tras unos segundos
      const t = setTimeout(() => show(isInAppBrowser() ? 'ios-inapp' : 'ios'), 3500)
      return () => clearTimeout(t)
    }

    const handler = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
      show('android')
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const handleInstall = async () => {
    if (!deferredPrompt) return
    await deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    setDeferredPrompt(null)
    dismiss(outcome === 'accepted')
  }

  if (!mode) return null

  return (
    <div
      className={`install-card${closing ? ' is-closing' : ''}`}
      role="dialog"
      aria-labelledby="install-title"
    >
      <button className="install-close" onClick={() => dismiss(true)} aria-label="Cerrar">
        <X size={16} />
      </button>

      <div className="install-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192x192.png" alt="" className="install-icon" />
        <div>
          <p id="install-title" className="install-title">Instala PYA Jalpan</p>
          <p className="install-sub">
            {mode === 'ios-inapp'
              ? 'Para instalarla, abre esta página en Safari.'
              : 'Ten el catálogo en tu pantalla de inicio, como una app.'}
          </p>
        </div>
      </div>

      {mode === 'android' && (
        <div className="install-actions">
          <button className="btn btn-ghost btn-sm" onClick={() => dismiss(true)}>Ahora no</button>
          <button className="btn btn-primary btn-sm" onClick={handleInstall}>
            <Download size={14} /> Instalar
          </button>
        </div>
      )}

      {mode === 'ios' && (
        <>
          <ol className="install-steps">
            <li>
              <span className="install-step-n">1</span>
              <span>
                Toca <span className="install-key"><Share size={13} /> Compartir</span>
                <small>Si no lo ves, toca primero <span className="install-key"><Ellipsis size={13} /></span></small>
              </span>
            </li>
            <li>
              <span className="install-step-n">2</span>
              <span>Elige <span className="install-key"><SquarePlus size={13} /> Agregar a pantalla de inicio</span></span>
            </li>
            <li>
              <span className="install-step-n">3</span>
              <span>Confirma con <strong>Agregar</strong></span>
            </li>
          </ol>
          <div className="install-actions">
            <button className="btn btn-secondary btn-sm" onClick={() => dismiss(true)}>Entendido</button>
          </div>
        </>
      )}

      {mode === 'ios-inapp' && (
        <>
          <ol className="install-steps">
            <li>
              <span className="install-step-n">1</span>
              <span>
                Toca <span className="install-key"><Ellipsis size={13} /></span> o <span className="install-key"><Share size={13} /></span> en esta ventana
              </span>
            </li>
            <li>
              <span className="install-step-n">2</span>
              <span>Elige <span className="install-key"><Compass size={13} /> Abrir en Safari</span></span>
            </li>
          </ol>
          <div className="install-actions">
            <button className="btn btn-secondary btn-sm" onClick={() => dismiss(true)}>Entendido</button>
          </div>
        </>
      )}
    </div>
  )
}
