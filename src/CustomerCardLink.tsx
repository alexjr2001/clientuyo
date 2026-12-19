import { useState } from 'react'
import { getSupabaseClient } from './supabase'
import { operationError } from './real-data'
import type { BusinessLanguage } from './real-data'

const words = {
  es: {
    notice: 'Quien tenga el enlace puede ver la tarjeta y copiar el QR. Compártelo solo con su titular.',
    local: 'Esta dirección solo se abre en este ordenador mientras uses localhost.',
    get: 'Obtener enlace de la tarjeta', open: 'Abrir tarjeta', copy: 'Copiar enlace', copied: 'Enlace copiado.',
    copyError: 'No se pudo copiar. Selecciona la dirección y cópiala manualmente.',
    revoke: 'Revocar enlace', confirm: '¿Revocar el enlace? Dejará de funcionar para quien lo tenga.',
    revoked: 'Enlace revocado.', label: 'Enlace de la tarjeta',
  },
  de: {
    notice: 'Wer den Link hat, kann die Karte ansehen und den QR-Code kopieren. Teile ihn nur mit dem Karteninhaber.',
    local: 'Diese Adresse funktioniert auf localhost nur auf diesem Computer.',
    get: 'Kartenlink abrufen', open: 'Karte öffnen', copy: 'Link kopieren', copied: 'Link kopiert.',
    copyError: 'Kopieren fehlgeschlagen. Markiere und kopiere die Adresse manuell.',
    revoke: 'Link widerrufen', confirm: 'Diesen Link widerrufen? Er funktioniert dann für niemanden mehr.',
    revoked: 'Link widerrufen.', label: 'Kartenlink',
  },
} satisfies Record<BusinessLanguage, Record<string, string>>

export default function CustomerCardLink({ businessId, customerId, language }: { businessId: string; customerId: string; language: BusinessLanguage }) {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const t = words[language]
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

  const issue = async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { data, error: issueError } = await getSupabaseClient().rpc('issue_customer_portal_link', { p_business_id: businessId, p_customer_id: customerId })
      if (issueError) throw issueError
      if (typeof data !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data)) throw new Error('Invalid card link response.')
      setUrl(`${window.location.origin}/cliente/#${data}`)
    } catch (issueError) {
      setError(operationError(issueError, language))
    } finally {
      setBusy(false)
    }
  }

  const revoke = async () => {
    if (!window.confirm(t.confirm)) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { error: revokeError } = await getSupabaseClient().rpc('revoke_customer_portal_link', { p_business_id: businessId, p_customer_id: customerId })
      if (revokeError) throw revokeError
      setUrl('')
      setNotice(t.revoked)
    } catch (revokeError) {
      setError(operationError(revokeError, language))
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    setError('')
    setNotice('')
    try {
      await navigator.clipboard.writeText(url)
      setNotice(t.copied)
    } catch (copyError) {
      console.error('Clientuyo: no se pudo copiar el enlace.', copyError instanceof Error ? copyError.name : 'Unknown error')
      setError(t.copyError)
    }
  }

  return <div className="customer-card-link">
    <p>{t.notice}</p>
    {local && <p>{t.local}</p>}
    {!url ? <button className="button button-outline" type="button" disabled={busy} onClick={() => void issue()}>{t.get}</button> : <>
      <label className="setting-field">{t.label}<input readOnly value={url} onFocus={(event) => event.currentTarget.select()} /></label>
      <div className="customer-card-link-actions"><a className="button button-outline" href={url} target="_blank" rel="noopener noreferrer">{t.open}</a><button className="button button-outline" type="button" disabled={busy} onClick={() => void copy()}>{t.copy}</button><button className="text-button" type="button" disabled={busy} onClick={() => void revoke()}>{t.revoke}</button></div>
    </>}
    {notice && <p className="platform-notice" role="status">{notice}</p>}
    {error && <p className="real-error" role="alert">{error}</p>}
  </div>
}
