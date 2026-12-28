import type { Metadata } from 'next'
import { Geist, Geist_Mono, Instrument_Serif } from 'next/font/google'
import './globals.css'
import AppShell from '@/components/layout/AppShell'
import ServiceWorkerRegistration from '@/components/ServiceWorkerRegistration'
import InstallPrompt from '@/components/InstallPrompt'
import AssistantWidget from '@/components/AssistantWidget'
import { AdminProvider } from '@/contexts/AdminContext'
import { isAdminSession } from '@/lib/auth'
import { Analytics } from '@vercel/analytics/next'

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
})

// Monoespaciada para etiquetas y datos técnicos (medidas, m², SKU)
const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
})

// Serif itálica, solo como acento editorial en titulares
const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  style: ['italic'],
  variable: '--font-serif',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Pisos y Azulejos de Jalpan',
  description: 'Sistema de inventario para Pisos y Azulejos de Jalpan',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'PYA Jalpan',
  },
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const isAdmin = await isAdminSession()

  return (
    <html lang="es" className={`${geist.variable} ${geistMono.variable} ${instrumentSerif.variable}`}>
      <head>
        <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="theme-color" content="#f3f2ee" />
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body>
        <AdminProvider isAdmin={isAdmin}>
          <AppShell>{children}</AppShell>
        </AdminProvider>
        <ServiceWorkerRegistration />
        <InstallPrompt />
        <AssistantWidget />
        <Analytics />
      </body>
    </html>
  )
}
