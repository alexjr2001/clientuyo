import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { getSupabaseClient } from './supabase'
import { operationError } from './real-data'

type Card = { customer_id: string; business_name: string; points: number; visits_total: number }
type Profile = { name: string | null; phone: string | null; birth_date: string | null; ambiguous_businesses: number }
type Business = { id: string; name: string; language: 'es' | 'de' }

function isCard(value: unknown): value is Card {
  return typeof value === 'object' && value !== null
    && 'customer_id' in value && typeof value.customer_id === 'string'
    && 'business_name' in value && typeof value.business_name === 'string'
    && 'points' in value && typeof value.points === 'number'
    && 'visits_total' in value && typeof value.visits_total === 'number'
}

export default function CustomerAccount({ businessId, signOut }: { businessId?: string; signOut: () => void }) {
  const [cards, setCards] = useState<Card[] | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [business, setBusiness] = useState<Business | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [consent, setConsent] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [selectedLanguage, setSelectedLanguage] = useState<'es' | 'de'>('es')
  const language = business?.language ?? selectedLanguage
  const de = language === 'de'

  useEffect(() => {
    let active = true
    void (async () => {
      const client = getSupabaseClient()
      const [cardsResult, profileResult, businessResult] = await Promise.all([
        client.rpc('get_my_customer_cards'),
        client.rpc('get_customer_account').single().overrideTypes<Profile, { merge: false }>(),
        businessId ? client.rpc('get_registration_business', { p_business_id: businessId }).maybeSingle().overrideTypes<Business, { merge: false }>() : Promise.resolve(null),
      ])
      if (cardsResult.error) throw cardsResult.error
      if (profileResult.error) throw profileResult.error
      if (businessResult?.error) throw businessResult.error
      if (!Array.isArray(cardsResult.data) || !cardsResult.data.every(isCard) || !profileResult.data) throw new Error('Invalid account response.')
      if (businessId && !businessResult?.data) throw new Error('Business not found.')
      if (active) {
        setCards(cardsResult.data)
        setProfile(profileResult.data)
        setName(profileResult.data.name ?? '')
        setPhone(profileResult.data.phone ?? '')
        setBirthDate(profileResult.data.birth_date ?? '')
        setBusiness(businessResult?.data ?? null)
      }
    })().catch((loadError: unknown) => { if (active) setError(operationError(loadError)) })
    return () => { active = false }
  }, [businessId])

  const register = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!businessId) return
    setBusy(true); setError('')
    try {
      const client = getSupabaseClient()
      const saved = await client.rpc('save_customer_profile', { p_name: name.trim(), p_phone: phone.trim() || null, p_birth_date: birthDate || null })
      if (saved.error) throw saved.error
      const result = await client.rpc('register_customer_for_business', { p_business_id: businessId, p_marketing_consent: consent })
      if (result.error) {
        if (result.error.code === 'P0001') {
          setError(de ? 'Doppelte Kundendaten müssen vom Geschäft geprüft werden.' : 'Hay registros duplicados. Pide al negocio que los revise.')
          return
        }
        throw result.error
      }
      if (typeof result.data !== 'string') throw new Error('Invalid registration result.')
      window.location.assign(`/mis-tarjetas/${result.data}`)
    } catch (saveError) {
      setError(operationError(saveError, language))
    } finally { setBusy(false) }
  }

  const setAccountPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      const { error: updateError } = await getSupabaseClient().auth.updateUser({ password })
      if (updateError) throw updateError
      setPassword('')
      setNotice(de ? 'Passwort gespeichert.' : 'Contraseña guardada.')
    } catch (updateError) {
      setError(operationError(updateError, language))
    } finally { setBusy(false) }
  }

  return <div className="customer-portal">
    <header className="portal-header"><a className="portal-header-brand" href="/"><img src="/favicon.svg" alt="" /><strong>Clientuyo</strong></a><div>{!businessId && <label className="real-language"><span className="sr-only">Idioma / Sprache</span><select value={selectedLanguage} onChange={(event) => setSelectedLanguage(event.target.value === 'de' ? 'de' : 'es')}><option value="es">Español</option><option value="de">Deutsch</option></select></label>} <button className="text-button" type="button" onClick={signOut}>{de ? 'Abmelden' : 'Cerrar sesión'}</button></div></header>
    <main className="customer-access"><section className="portal-panel customer-access-panel">
      <h1>{businessId ? (business ? `${de ? 'Anmeldung bei' : 'Registro en'} ${business.name}` : de ? 'Geschäft wird geladen…' : 'Cargando negocio…') : de ? 'Meine Karten' : 'Mis tarjetas'}</h1>
      {error && <p className="real-error" role="alert">{error}</p>}
      {!cards && !error && <p className="real-loading" role="status">{de ? 'Wird geladen…' : 'Cargando…'}</p>}
      {profile && Number(profile.ambiguous_businesses) > 0 && <p className="real-error" role="alert">{de ? 'Ein Geschäft hat doppelte Einträge für deine E-Mail. Bitte das Geschäft um Prüfung.' : 'Hay registros duplicados con tu correo en un negocio. Pide al negocio que los revise.'}</p>}
      {businessId && business && profile && <form className="customer-access-content" onSubmit={(event) => void register(event)}>
        <p>{de ? 'Prüfe deine Daten und bestätige die Anmeldung bei diesem Geschäft.' : 'Revisa tus datos y confirma tu registro en este negocio.'}</p>
        <label className="setting-field"><span>{de ? 'Vor- und Nachname' : 'Nombre y apellidos'}</span><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} /></label>
        <label className="setting-field"><span>{de ? 'Telefon' : 'Teléfono'}</span><input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={40} /></label>
        <label className="setting-field"><span>{de ? 'Geburtsdatum' : 'Fecha de nacimiento'}</span><input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} /></label>
        <label className="real-consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>{de ? 'Ich stimme Werbung von diesem Geschäft zu.' : 'Acepto recibir comunicaciones comerciales de este negocio.'}</span></label>
        <button className="button button-primary" type="submit" disabled={busy}>{de ? 'Registrierung bestätigen' : 'Confirmar registro'}</button>
      </form>}
      {!businessId && cards && <div className="customer-access-content">
        {cards.length ? cards.map((card) => <a className="point-reward-option" key={card.customer_id} href={`/mis-tarjetas/${card.customer_id}`}><span><strong>{card.business_name}</strong><small>{card.visits_total} {de ? 'Besuche' : 'visitas'} · {card.points} {de ? 'Punkte' : 'puntos'}</small></span><b>→</b></a>) : <p>{de ? 'Du hast noch keine Karten. Scanne den Registrierungs-QR eines Geschäfts.' : 'Aún no tienes tarjetas. Escanea el QR de registro de un negocio.'}</p>}
        <a className="text-button" href="/">{de ? 'Zur Startseite' : 'Ir al inicio'}</a>
        <form className="customer-access-content" onSubmit={(event) => void setAccountPassword(event)}>
          <label className="setting-field"><span>{de ? 'Passwort erstellen oder ändern' : 'Crear o cambiar contraseña'}</span><input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required /></label>
          <button className="button button-outline" disabled={busy} type="submit">{de ? 'Passwort speichern' : 'Guardar contraseña'}</button>
        </form>
        {notice && <p className="platform-notice" role="status">{notice}</p>}
      </div>}
    </section></main>
  </div>
}
