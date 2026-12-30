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

// Los m² se muestran con 2 decimales, así que un dato tecleado puede diferir
// hasta 0.005 m² del real. Sin este margen, escribir justo lo que cubren las
// piezas (2.16) pedía una pieza de más.
const M2_TOLERANCE = 0.0051

/** Unidades enteras (cajas o piezas) para cubrir `m2`, mínimo una. */
export function unitsToCover(m2: number, m2PerUnit: number): number {
  if (!(m2 > 0) || !(m2PerUnit > 0)) return 0
  return Math.max(1, Math.ceil((m2 - M2_TOLERANCE) / m2PerUnit))
}

/** Cajas completas + piezas sueltas para cubrir `m2`. */
export function boxesAndPieces(m2: number, m2PerBox: number, m2PerPiece: number, piecesPerBox: number) {
  if (!(m2 > 0) || !(m2PerBox > 0)) return { boxes: 0, pieces: 0 }
  const boxes = Math.floor((m2 + M2_TOLERANCE) / m2PerBox)
  const rest = m2 - boxes * m2PerBox
  const pieces = rest > M2_TOLERANCE ? unitsToCover(rest, m2PerPiece) : 0
  // Si las sueltas ya completan una caja, se entrega la caja
  return piecesPerBox > 0 && pieces >= piecesPerBox ? { boxes: boxes + 1, pieces: 0 } : { boxes, pieces }
}

// Calibrada contra etiqueta del bote (5 kg, separación 3 mm):
// 20×20→12 m², 40×40→22 m², 60×60→30 m²
export function calcGroutKgPerSqm(widthCm: number, heightCm: number, jointMm: number): number {
  return 4.58 * (widthCm + heightCm) / (widthCm * heightCm) * (jointMm / 3)
}

/** m² que hay en existencia: sqm_per_box es de la caja o, si se vende por pieza, de la pieza. */
export function stockM2(p: { stock: number; sqm_per_box: number | null }): number {
  return Math.round(p.stock * (p.sqm_per_box || 0) * 100) / 100
}
