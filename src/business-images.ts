import type { ChangeEvent } from 'react'
import { getSupabaseClient } from './supabase'

export const BUSINESS_IMAGES_BUCKET = 'business-images'
export const MAX_BUSINESS_IMAGE_SIZE = 2 * 1024 * 1024
export const BUSINESS_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const

export type BusinessImageKind = 'logo' | 'card'

export function isBusinessImage(file: File): boolean {
  return BUSINESS_IMAGE_TYPES.some((type) => type === file.type) && file.size <= MAX_BUSINESS_IMAGE_SIZE
}

export function readBusinessImage(event: ChangeEvent<HTMLInputElement>): File | undefined {
  const file = event.target.files?.[0]
  event.target.value = ''
  return file
}

export function businessImageUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined
  return getSupabaseClient().storage.from(BUSINESS_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl
}

export async function uploadBusinessImage(businessId: string, kind: BusinessImageKind, file: File): Promise<string> {
  if (!isBusinessImage(file)) throw new Error('Invalid business image')
  const extensions: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
  const path = `${businessId}/${kind}/${crypto.randomUUID()}.${extensions[file.type]}`
  const { error } = await getSupabaseClient().storage.from(BUSINESS_IMAGES_BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  })
  if (error) throw error
  return path
}

export async function removeBusinessImage(path: string): Promise<void> {
  const { error } = await getSupabaseClient().storage.from(BUSINESS_IMAGES_BUCKET).remove([path])
  if (error) throw error
}
