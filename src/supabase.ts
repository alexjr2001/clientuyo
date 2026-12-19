import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | undefined

export function getSupabaseClient(): SupabaseClient {
  if (client) return client

  const url = import.meta.env.VITE_SUPABASE_URL
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

  if (!url || !publishableKey) {
    throw new Error('Faltan VITE_SUPABASE_URL y/o VITE_SUPABASE_PUBLISHABLE_KEY en la configuración de Supabase.')
  }
  if (publishableKey.startsWith('sb_secret_')) {
    throw new Error('La clave secreta de Supabase no debe utilizarse en el navegador; utiliza la clave publicable.')
  }

  client = createClient(url, publishableKey)
  return client
}
