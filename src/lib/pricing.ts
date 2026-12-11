// Cálculos de área y precio de una pieza, compartidos por la ficha de
// producto, las calculadoras y el registro.

interface PricingInput {
  sale_unit: 'caja' | 'pieza' | string | null
  price_per_sqm: number | null
  sqm_per_box: number | null // en modo "pieza" guarda los m² de UNA pieza
  pieces_per_box: number | null
  width?: number | null // cm
  height?: number | null // cm
}

/** m² que cubre una pieza según su medida real (ej. 60.5 × 60.5 cm = 0.366 m²). */
export function sizeAreaM2(width?: number | null, height?: number | null): number | null {
  return width && height && width > 0 && height > 0 ? (width * height) / 10000 : null
}

/**
 * m² que cubre una pieza: en modo "pieza" es el dato registrado; en modo caja
 * se toma de la medida (ancho × alto) y, si no hay medida, se reparte el m²
 * de la caja entre sus piezas.
 */
export function pieceAreaM2(p: PricingInput): number | null {
  if (p.sale_unit === 'pieza') return p.sqm_per_box || sizeAreaM2(p.width, p.height)
  return sizeAreaM2(p.width, p.height) ?? (p.sqm_per_box && p.pieces_per_box ? p.sqm_per_box / p.pieces_per_box : null)
}

/** Precio de una pieza = m² que cubre la pieza × precio por m². */
export function piecePrice(p: PricingInput): number | null {
  const area = pieceAreaM2(p)
  return area && p.price_per_sqm ? area * p.price_per_sqm : null
}

/**
 * Precio de la caja = m² registrados por caja × precio por m². En modo pieza
 * (donde sqm_per_box es de una pieza) es el precio por pieza × piezas por caja.
 */
export function boxPrice(p: PricingInput): number | null {
  if (!p.price_per_sqm) return null
  if (p.sale_unit === 'pieza') {
    const each = piecePrice(p)
    return each && p.pieces_per_box ? each * p.pieces_per_box : null
  }
  return p.sqm_per_box ? p.sqm_per_box * p.price_per_sqm : null
}

/** Etiqueta de medida sin ceros de sobra: 60.5 × 60.5 → "60.5x60.5". */
export function sizeLabel(width: number, height: number): string {
  const f = (n: number) => String(Math.round(n * 100) / 100)
  return `${f(width)}x${f(height)}`
}
