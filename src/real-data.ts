import { getSupabaseClient } from './supabase'

export type BusinessLanguage = 'es' | 'de'
export type MemberRole = 'admin' | 'employee'
export type Business = { id: string; name: string; language: BusinessLanguage; card_color: string; card_accent_color: string; logo_path: string | null; card_image_path: string | null }
export type Branch = { id: string; business_id: string; name: string }
export type Membership = { business_id: string; user_id: string; role: MemberRole }
export type WorkspaceData = { operator: boolean; businesses: Business[]; branches: Branch[]; memberships: Membership[] }

export async function loadWorkspace(): Promise<WorkspaceData> {
  const client = getSupabaseClient()
  const [operator, businesses, branches, memberships] = await Promise.all([
    client.rpc('current_user_is_operator'),
    client.from('businesses').select('id, name, language, card_color, card_accent_color, logo_path, card_image_path').order('name').overrideTypes<Business[], { merge: false }>(),
    client.from('branches').select('id, business_id, name').order('name').overrideTypes<Branch[], { merge: false }>(),
    client.from('business_memberships').select('business_id, user_id, role').overrideTypes<Membership[], { merge: false }>(),
  ])
  for (const result of [operator, businesses, branches, memberships]) {
    if (result.error) throw result.error
  }
  if (typeof operator.data !== 'boolean' || !businesses.data || !branches.data || !memberships.data) {
    throw new Error('Supabase devolvió datos de acceso incompletos.')
  }
  return { operator: operator.data, businesses: businesses.data, branches: branches.data, memberships: memberships.data }
}

export function operationError(error: unknown, language: BusinessLanguage = 'es'): string {
  const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' ? error.code : ''
  console.error('Clientuyo: operación de Supabase fallida.', code || (error instanceof Error ? error.name : 'Unknown error'))
  const messages = language === 'de' ? {
    permission: 'Du hast keine Berechtigung für diese Aktion.',
    duplicate: 'Dieser Eintrag existiert bereits.',
    user: 'Diese Benutzer-ID wurde nicht gefunden.',
    invalid: 'Bitte überprüfe die eingegebenen Daten.',
    migration: 'Die Datenbank ist noch nicht vollständig eingerichtet.',
    generic: 'Die Aktion konnte nicht abgeschlossen werden. Bitte versuche es erneut.',
  } : {
    permission: 'No tienes permiso para realizar esta acción.',
    duplicate: 'Este registro ya existe.',
    user: 'No se encontró ese identificador de usuario.',
    invalid: 'Revisa los datos introducidos.',
    migration: 'La base de datos aún no está completamente configurada.',
    generic: 'No se pudo completar la operación. Inténtalo de nuevo.',
  }
  if (code === '42501' || code === 'PGRST301') return messages.permission
  if (code === '23505') return messages.duplicate
  if (code === '23503') return messages.user
  if (code === '23514' || code === '22P02' || code === '22023') return messages.invalid
  if (code === 'PGRST202' || code === 'PGRST205' || code === '42P01') return messages.migration
  return messages.generic
}
