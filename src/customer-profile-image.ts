import { getSupabaseClient } from './supabase'

export const CUSTOMER_PROFILE_IMAGES_BUCKET = 'customer-profile-images'
const TYPES = ['image/png', 'image/jpeg', 'image/webp']
const MAX_SIZE = 2 * 1024 * 1024

export function validProfileImage(file: File): boolean {
  return TYPES.includes(file.type) && file.size <= MAX_SIZE
}

export function profileImageUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined
  return getSupabaseClient().storage.from(CUSTOMER_PROFILE_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl
}

export async function uploadProfileImage(userId: string, file: File): Promise<string> {
  if (!validProfileImage(file)) throw new Error('Invalid profile image')
  const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${userId}/${crypto.randomUUID()}.${extension}`
  const { error } = await getSupabaseClient().storage.from(CUSTOMER_PROFILE_IMAGES_BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  })
  if (error) throw error
  return path
}

export async function removeProfileImage(path: string): Promise<void> {
  const { error } = await getSupabaseClient().storage.from(CUSTOMER_PROFILE_IMAGES_BUCKET).remove([path])
  if (error) throw error
}
