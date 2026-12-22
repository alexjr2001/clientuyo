import { useState } from 'react'

export default function CampaignUnsubscribe() {
  const parameters = new URLSearchParams(window.location.search)
  const token = parameters.get('token')
  const de = parameters.get('lang') === 'de'
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  const unsubscribe = async () => {
    if (!token || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) {
      setError(de ? 'Dieser Link ist ungültig.' : 'Este enlace no es válido.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
      if (!supabaseUrl) throw new Error('Supabase URL is not configured')
      const response = await fetch(`${supabaseUrl}/functions/v1/campaign-unsubscribe?token=${encodeURIComponent(token)}`, { method: 'POST' })
      if (!response.ok) throw new Error(`Unsubscribe returned HTTP ${response.status}`)
      setDone(true)
    } catch (requestError) {
      console.error('Clientuyo: no se pudo cancelar la suscripción.', requestError instanceof Error ? requestError.message : 'Unknown error')
      setError(de ? 'Die Abmeldung ist fehlgeschlagen. Bitte versuche es erneut.' : 'No se pudo cancelar la suscripción. Inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="customer-portal">
    <header className="portal-header"><a className="portal-header-brand" href="/"><img src="/favicon.svg" alt="" /><strong>Clientuyo</strong></a></header>
    <main className="customer-access"><section className="portal-panel customer-access-panel">
      <h1>{de ? 'Werbung abbestellen' : 'Cancelar comunicaciones comerciales'}</h1>
      {done
        ? <p role="status">{de ? 'Du erhältst keine Werbe-E-Mails mehr von diesem Geschäft.' : 'Ya no recibirás correos promocionales de este negocio.'}</p>
        : <div className="customer-access-content">
          <p>{de ? 'Möchtest du keine Werbe-E-Mails von diesem Geschäft mehr erhalten?' : 'Dejarás de recibir correos promocionales de este negocio.'}</p>
          {error && <p className="real-error" role="alert">{error}</p>}
          <button className="button button-primary" type="button" disabled={busy} onClick={() => void unsubscribe()}>{de ? 'Abmeldung bestätigen' : 'Confirmar cancelación'}</button>
        </div>}
    </section></main>
  </div>
}
