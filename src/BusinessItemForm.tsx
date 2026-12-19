import { useState } from 'react'
import type { FormEvent } from 'react'
import { getSupabaseClient } from './supabase'
import { operationError } from './real-data'
import type { Business } from './real-data'

const words = {
  es: { name: 'Nombre', points: 'Puntos necesarios', visits: 'Visitas necesarias', save: 'Guardar', cancel: 'Cancelar' },
  de: { name: 'Name', points: 'Benötigte Punkte', visits: 'Benötigte Besuche', save: 'Speichern', cancel: 'Abbrechen' },
} as const

export default function BusinessItemForm({ business, section, onCancel, onSaved }: { business: Business; section: 'loyalty' | 'visit-reward'; onCancel: () => void; onSaved: () => void }) {
  const [name, setName] = useState('')
  const [points, setPoints] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const t = words[business.language]

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const client = getSupabaseClient()
      const result = section === 'loyalty'
        ? await client.from('rewards').insert({ business_id: business.id, name: name.trim(), points_required: Number(points) })
        : await client.from('visit_reward_programs').insert({ business_id: business.id, name: name.trim(), visits_required: Number(points) })
      if (result.error) throw result.error
      onSaved()
    } catch (saveError) {
      setError(operationError(saveError, business.language))
    } finally {
      setBusy(false)
    }
  }

  return <form className="panel real-customer-form" onSubmit={(event) => void save(event)}>
    {error && <p className="real-error" role="alert">{error}</p>}
    <label className="setting-field"><span>{t.name}</span><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} /></label>
    <label className="setting-field"><span>{section === 'visit-reward' ? t.visits : t.points}</span><input type="number" min="1" max={section === 'visit-reward' ? '100000' : '2147483647'} step="1" value={points} onChange={(event) => setPoints(event.target.value)} required /></label>
    <div className="delete-actions"><button className="button button-outline" type="button" disabled={busy} onClick={onCancel}>{t.cancel}</button><button className="button button-primary" type="submit" disabled={busy}>{t.save}</button></div>
  </form>
}
