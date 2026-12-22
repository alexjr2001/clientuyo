import { useEffect, useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { loadWorkspace } from './real-data'
import { getSupabaseClient } from './supabase'
import type { BusinessLanguage } from './real-data'

type CustomerCard = { customer_id: string }

function isCustomerCard(value: unknown): value is CustomerCard {
  return typeof value === 'object' && value !== null
    && 'customer_id' in value && typeof value.customer_id === 'string'
}

export default function WorkspaceSwitch({ language, inCustomerArea }: { language: BusinessLanguage; inCustomerArea: boolean }) {
  const [target, setTarget] = useState('')
  const de = language === 'de'

  useEffect(() => {
    let active = true
    void Promise.all([loadWorkspace(), getSupabaseClient().rpc('get_my_customer_cards')]).then(([workspace, cards]) => {
      if (cards.error) throw cards.error
      if (!Array.isArray(cards.data) || !cards.data.every(isCustomerCard)) throw new Error('Invalid workspace profiles.')
      if (!active) return
      const destination = inCustomerArea
        ? workspace.businesses[0] ? `/negocio/${workspace.businesses[0].id}` : workspace.operator ? '/plataforma' : ''
        : cards.data.length ? '/mis-tarjetas' : ''
      setTarget(destination)
    }).catch((error: unknown) => {
      console.error('Clientuyo: no se pudo preparar el cambio de espacio.', error instanceof Error ? error.name : 'Unknown error')
    })
    return () => { active = false }
  }, [inCustomerArea])

  if (!target) return null
  return <a className="button button-outline workspace-switch-button" href={target}>
    <ArrowLeftRight size={14} />
    {inCustomerArea ? (de ? 'Zum Geschäftspanel' : 'Cambiar a panel de negocio') : (de ? 'Zum Kundenbereich' : 'Cambiar a cliente')}
  </a>
}
