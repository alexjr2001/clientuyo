import { useState } from 'react'
import type { FormEvent } from 'react'
import { getSupabaseClient } from './supabase'
import { operationError } from './real-data'
import type { Business } from './real-data'

const words = {
  es: {
    name: 'Nombre y apellidos',
    email: 'Correo electrónico',
    phone: 'Teléfono',
    birthDate: 'Fecha de nacimiento',
    consent: 'El cliente acepta recibir comunicaciones comerciales',
    save: 'Guardar cliente',
    cancel: 'Cancelar',
  },
  de: {
    name: 'Vor- und Nachname',
    email: 'E-Mail-Adresse',
    phone: 'Telefon',
    birthDate: 'Geburtsdatum',
    consent: 'Der Kunde stimmt dem Erhalt von Werbemitteilungen zu',
    save: 'Kunden speichern',
    cancel: 'Abbrechen',
  },
} as const

export default function CustomerForm({ business, onCancel, onSaved }: { business: Business; onCancel: () => void; onSaved: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const t = words[business.language]

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { error: insertError } = await getSupabaseClient().from('customers').insert({
        business_id: business.id,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        birth_date: birthDate || null,
        marketing_consent: consent,
      })
      if (insertError) throw insertError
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
    <label className="setting-field"><span>{t.email}</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} /></label>
    <label className="setting-field"><span>{t.phone}</span><input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={40} /></label>
    <label className="setting-field"><span>{t.birthDate}</span><input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} /></label>
    <label className="real-consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>{t.consent}</span></label>
    <div className="delete-actions"><button className="button button-outline" type="button" disabled={busy} onClick={onCancel}>{t.cancel}</button><button className="button button-primary" type="submit" disabled={busy}>{t.save}</button></div>
  </form>
}
