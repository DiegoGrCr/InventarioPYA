// Colores para filtrar el catálogo. Cada uno agrupa las formas en que el
// personal lo escribe al registrar ("Cafe", "café", "Moka"...).

export interface ColorFamily {
  label: string
  /** Muestra de color; null = varios colores */
  swatch: string | null
  terms: string[]
}

export const COLORS: ColorFamily[] = [
  { label: 'Blanco', swatch: '#ffffff', terms: ['blanco', 'blanca'] },
  { label: 'Hueso', swatch: '#efe6d2', terms: ['hueso', 'marfil', 'merfil', 'crema'] },
  { label: 'Beige', swatch: '#d9c3a0', terms: ['beige'] },
  { label: 'Café', swatch: '#7b5236', terms: ['cafe', 'café', 'moka', 'chocolate', 'marron', 'marrón'] },
  { label: 'Gris', swatch: '#9a9c9b', terms: ['gris'] },
  { label: 'Negro', swatch: '#232323', terms: ['negro', 'negra'] },
  { label: 'Azul', swatch: '#33638f', terms: ['azul'] },
  { label: 'Verde', swatch: '#4f7a55', terms: ['verde'] },
  { label: 'Rojo', swatch: '#a4392f', terms: ['rojo', 'roja'] },
  { label: 'Naranja', swatch: '#cf7a3c', terms: ['naranja', 'salmon', 'salmón'] },
  { label: 'Multicolor', swatch: null, terms: ['multicolor', 'mix'] },
]

/** Palabras a buscar para un color: las de su grupo o, si no es uno conocido, la misma. */
export function colorTerms(color: string): string[] {
  const c = color.trim().toLowerCase()
  // "grises", "blancas", "negros" → también caen en su grupo
  const family = COLORS.find(f => f.label.toLowerCase() === c || f.terms.some(t => c === t || c === `${t}s` || c === `${t}es`))
  return family ? family.terms : c ? [c] : []
}

export function findColor(color: string): ColorFamily | undefined {
  const terms = colorTerms(color)
  return COLORS.find(f => f.terms === terms)
}

/** "Gris,Beige" → ['Gris', 'Beige'] */
export function parseColors(param?: string | null): string[] {
  return (param || '').split(',').map(c => c.trim()).filter(Boolean).slice(0, 12)
}
