// Búsqueda tolerante: sin acentos, en singular o plural, masculino o femenino.

export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/(\d)\s*[x×]\s*(?=\d)/g, '$1x')
    // El punto solo cuenta dentro de un número (60.5), no al final de una frase
    .replace(/\.(?!\d)|(?<!\d)\./g, ' ')
    .replace(/[^a-z0-9.]+/g, ' ')
    .trim()
}

const STOPWORDS = new Set(['de', 'del', 'para', 'con', 'el', 'la', 'los', 'las', 'un', 'una', 'y', 'o', 'en', 'tipo', 'que', 'color', 'cm'])

/** "Boquillas negras" → ['boquill', 'negr'] */
export function searchStems(text: string): string[] {
  return normalize(text).split(' ').filter(w => w && !STOPWORDS.has(w)).map(w => {
    if (/\d/.test(w)) return w
    if (w.length > 5 && /[^aeiou]es$/.test(w)) w = w.slice(0, -2)
    else if (w.length > 4 && w.endsWith('s')) w = w.slice(0, -1)
    return w.length > 3 && /[ao]$/.test(w) ? w.slice(0, -1) : w
  })
}
