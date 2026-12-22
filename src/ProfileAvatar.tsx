import { useEffect, useState } from 'react'
import { UserRound } from 'lucide-react'
import { getSupabaseClient } from './supabase'
import { profileImageUrl } from './customer-profile-image'

type Profile = { name: string | null; photo_path: string | null }

export default function ProfileAvatar() {
  const [profile, setProfile] = useState<Profile | null>(null)

  useEffect(() => {
    let active = true
    const load = () => {
      void getSupabaseClient().rpc('get_customer_account').single().overrideTypes<Profile, { merge: false }>().then(({ data, error }) => {
        if (error) {
          console.error('Clientuyo: no se pudo cargar el avatar.', error.code)
          return
        }
        if (active && data) setProfile(data)
      })
    }
    load()
    window.addEventListener('clientuyo:profile-updated', load)
    return () => { active = false; window.removeEventListener('clientuyo:profile-updated', load) }
  }, [])

  const image = profileImageUrl(profile?.photo_path)
  return <a className="customer-profile-avatar" href="/mis-tarjetas#perfil" aria-label="Mi perfil">
    {image ? <img src={image} alt="" /> : <UserRound size={18} />}
  </a>
}
