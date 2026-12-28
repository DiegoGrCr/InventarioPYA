import { Fragment, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronRight } from 'lucide-react'
import BackButton from '@/components/BackButton'
import { formatPrice } from '@/lib/utils'

/* ---------- Barra superior: regresar + ruta + acciones ---------- */
export function DetailTopBar({
  backHref,
  crumbs,
  children,
}: {
  backHref: string
  crumbs: { label: string; href?: string }[]
  children?: ReactNode
}) {
  return (
    <div className="detail-topbar">
      <div className="detail-topbar-left">
        <BackButton fallbackHref={backHref} />
        <nav className="detail-crumbs" aria-label="Ruta">
          {crumbs.map((c, i) => (
            <Fragment key={i}>
              {i > 0 && <ChevronRight size={14} className="detail-crumbs-sep" />}
              {c.href ? <Link href={c.href}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
            </Fragment>
          ))}
        </nav>
      </div>
      {children && <div className="detail-topbar-actions">{children}</div>}
    </div>
  )
}

/* ---------- Encabezado: marca, nombre, chips ---------- */
export function DetailHeading({
  eyebrow,
  eyebrowHref,
  title,
  chips,
  meta,
}: {
  eyebrow?: string | null
  eyebrowHref?: string
  title: string
  chips?: ReactNode
  meta?: ReactNode
}) {
  return (
    <header className="detail-heading">
      {eyebrow && (eyebrowHref
        ? <Link href={eyebrowHref} className="detail-eyebrow">{eyebrow}</Link>
        : <span className="detail-eyebrow">{eyebrow}</span>)}
      <h1 className="detail-title">{title}</h1>
      {chips && <div className="detail-chips">{chips}</div>}
      {meta && <p className="detail-meta">{meta}</p>}
    </header>
  )
}

/* ---------- Tarjeta de precio (con el panel de inventario dentro) ---------- */
export type PriceFact = { label: string; value: ReactNode; unit?: string }

export function PriceCard({
  price,
  unit,
  facts = [],
  action,
  children,
}: {
  price: number | null | undefined
  /** Ej. "m²", "pieza". Se muestra como "/m²". */
  unit?: string
  /** Datos de la presentación: m² por caja, piezas por caja, precio por caja... */
  facts?: PriceFact[]
  /** Botón a un lado del precio (calculadora) */
  action?: ReactNode
  children?: ReactNode
}) {
  const visibleFacts = facts.filter(f => f.value !== null && f.value !== undefined && f.value !== '' && f.value !== false)
  return (
    <section className="price-card" aria-label="Precio e inventario">
      <div className="price-card-main">
        <div>
        <div className="price-card-label">Precio{unit ? ` por ${unit}` : ''}</div>
        {price ? (
          <div className="price-card-value">
            {formatPrice(price)}
            {unit && <span className="price-card-unit">/{unit}</span>}
          </div>
        ) : (
          <div className="price-card-value is-empty">Sin precio</div>
        )}
        </div>
        {action}
      </div>
      {visibleFacts.length > 0 && (
        <dl className="price-facts">
          {visibleFacts.map(f => (
            <div key={f.label} className="price-fact">
              <dt>{f.label}</dt>
              <dd>{f.value}{f.unit && <small>{f.unit}</small>}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </section>
  )
}

/* ---------- Sección desplegable ---------- */
export function Collapsible({
  title,
  icon,
  hint,
  defaultOpen = false,
  children,
}: {
  title: string
  icon?: ReactNode
  hint?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}) {
  return (
    <details className="collapsible" open={defaultOpen}>
      <summary>
        <span className="collapsible-title">
          {icon && <span className="collapsible-icon">{icon}</span>}
          {title}
        </span>
        {hint && <span className="collapsible-hint">{hint}</span>}
        <ChevronDown size={18} className="collapsible-chevron" />
      </summary>
      <div className="collapsible-body">{children}</div>
    </details>
  )
}

/* ---------- Lista de especificaciones ---------- */
export function SpecList({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  const visible = rows.filter(r => r.value !== null && r.value !== undefined && r.value !== '' && r.value !== false)
  return (
    <dl className="spec-list">
      {visible.map(r => (
        <div key={r.label} className="spec-row">
          <dt>{r.label}</dt>
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}
