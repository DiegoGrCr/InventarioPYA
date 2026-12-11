'use server'

import { createServerSupabaseClient } from '@/lib/supabase/server'
import { createAdminSupabaseClient } from '@/lib/supabase/adminClient'
import { requireAdmin } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import { sizeLabel } from '@/lib/pricing'
import type { Brand, Size } from '@/lib/types'

export async function getBrands() {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase.from('brands').select('*').order('name')
  if (error) throw error
  return data || []
}

// Si ya existe una marca con ese nombre (sin importar mayúsculas), devuelve
// esa en vez de duplicarla — se usa también desde el registro de productos.
export async function createBrand(name: string, isImported: boolean = false): Promise<{ error: string } | { success: true; brand: Brand }> {
  const authError = await requireAdmin()
  if (authError) return { error: authError.error }
  const clean = name.trim().replace(/\s+/g, ' ')
  if (!clean) return { error: 'Escribe el nombre de la marca' }
  const supabase = createAdminSupabaseClient()

  const { data: all } = await supabase.from('brands').select('*')
  const existing = (all || []).find(b => b.name.trim().toLowerCase() === clean.toLowerCase())
  if (existing) return { success: true, brand: existing as Brand }

  const { data, error } = await supabase.from('brands').insert({ name: clean, is_imported: isImported }).select('*').single()
  if (error) return { error: error.message }
  revalidatePath('/marcas')
  return { success: true, brand: data as Brand }
}

export async function deleteBrand(id: string) {
  const authError = await requireAdmin()
  if (authError) return { error: authError.error }
  const supabase = createAdminSupabaseClient()
  const { error } = await supabase.from('brands').delete().eq('id', id)
  if (error) return { error: error.message }
  revalidatePath('/marcas')
  return { success: true }
}

export async function getSizes() {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase.from('sizes').select('*')
  if (error) throw error
  return (data || []).sort((a, b) => (a.width * a.height) - (b.width * b.height))
}

// Acepta decimales (ej. 60.5 x 60.5): hay piezas cuya medida real no es la
// nominal, y el área exacta se usa para el precio por pieza y la calculadora.
// Si la medida ya existe, devuelve la existente en vez de duplicarla.
export async function createSize(width: number, height: number): Promise<{ error: string } | { success: true; size: Size }> {
  const authError = await requireAdmin()
  if (authError) return { error: authError.error }
  if (!(width > 0 && height > 0 && width < 1000 && height < 1000)) return { error: 'Medida inválida' }
  const w = Math.round(width * 100) / 100
  const h = Math.round(height * 100) / 100
  const supabase = createAdminSupabaseClient()
  const label = sizeLabel(w, h)

  const { data: existing } = await supabase.from('sizes').select('*').eq('label', label).maybeSingle()
  if (existing) return { success: true, size: existing as Size }

  const { data, error } = await supabase.from('sizes').insert({ width: w, height: h, label }).select('*').single()
  if (error) {
    if (/integer/i.test(error.message)) return { error: 'La base de datos aún no acepta medidas con decimales (falta actualizarla en Supabase).' }
    return { error: error.message }
  }
  revalidatePath('/medidas')
  return { success: true, size: data as Size }
}

export async function deleteSize(id: string) {
  const authError = await requireAdmin()
  if (authError) return { error: authError.error }
  const supabase = createAdminSupabaseClient()
  const { error } = await supabase.from('sizes').delete().eq('id', id)
  if (error) return { error: error.message }
  revalidatePath('/medidas')
  return { success: true }
}
