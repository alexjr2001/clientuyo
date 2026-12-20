import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Mail, ShieldCheck } from 'lucide-react'
import type { AppLanguage } from './Extensions'
import { getSupabaseClient } from './supabase'

const copy = {
  es: {
    title: 'Acceso de clientes',
    intro: 'Enviaremos un código de un solo uso a tu correo.',
    email: 'Correo electrónico',
    send: 'Enviar código',
    sending: 'Enviando…',
    code: 'Código de acceso',
    codeHint: 'Introduce el código enviado a',
    verify: 'Verificar código',
    verifying: 'Verificando…',
    resend: 'Volver a enviar',
    changeEmail: 'Cambiar correo',
    authenticated: 'Sesión iniciada',
    pending: 'La conexión con tus tarjetas y datos reales aún está en desarrollo.',
    signOut: 'Cerrar sesión',
    signingOut: 'Cerrando sesión…',
    loading: 'Comprobando sesión…',
    configError: 'No se pudo iniciar el acceso. Revisa la configuración de Supabase.',
    sendError: 'No se pudo enviar el código. Comprueba el correo o inténtalo más tarde.',
    verifyError: 'No se pudo verificar el código. Compruébalo o solicita uno nuevo.',
    signOutError: 'No se pudo cerrar la sesión. Inténtalo de nuevo.',
    demoNote: 'Las tarjetas de clientes aún no están disponibles.',
  },
  de: {
    title: 'Kundenzugang',
    intro: 'Wir senden einen einmaligen Code an deine E-Mail-Adresse.',
    email: 'E-Mail-Adresse',
    send: 'Code senden',
    sending: 'Wird gesendet…',
    code: 'Zugangscode',
    codeHint: 'Gib den Code ein, der gesendet wurde an',
    verify: 'Code bestätigen',
    verifying: 'Wird bestätigt…',
    resend: 'Erneut senden',
    changeEmail: 'E-Mail ändern',
    authenticated: 'Angemeldet',
    pending: 'Die Verbindung zu deinen Karten und echten Daten wird noch entwickelt.',
    signOut: 'Abmelden',
    signingOut: 'Abmeldung läuft…',
    loading: 'Sitzung wird geprüft…',
    configError: 'Der Zugang konnte nicht gestartet werden. Prüfe die Supabase-Konfiguration.',
    sendError: 'Der Code konnte nicht gesendet werden. Prüfe die E-Mail-Adresse oder versuche es später erneut.',
    verifyError: 'Der Code konnte nicht bestätigt werden. Prüfe ihn oder fordere einen neuen an.',
    signOutError: 'Die Abmeldung ist fehlgeschlagen. Versuche es erneut.',
    demoNote: 'Die Kundenkarten sind noch nicht verfügbar.',
  },
} satisfies Record<AppLanguage, Record<string, string>>

function logAuthError(action: string, error: unknown) {
  console.error(`Clientuyo: ${action}`, error instanceof Error ? error.name : 'Unknown error')
}

export default function CustomerAccess({ language }: { language: AppLanguage }) {
  const [email, setEmail] = useState('')
  const [token, setToken] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [sessionActive, setSessionActive] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const t = copy[language]

  useEffect(() => {
    try {
      const { data: { subscription } } = getSupabaseClient().auth.onAuthStateChange((_event, session) => {
        setSessionActive(Boolean(session))
        setLoading(false)
      })
      return () => subscription.unsubscribe()
    } catch (authError) {
      logAuthError('No se pudo inicializar Supabase Auth.', authError)
      setError(copy[language].configError)
      setLoading(false)
    }
  }, [language])

  const sendCode = async () => {
    setBusy(true)
    setError('')
    try {
      const { error: authError } = await getSupabaseClient().auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: false },
      })
      if (authError) {
        logAuthError('No se pudo enviar el código.', authError)
        setError(t.sendError)
        return
      }
      setToken('')
      setStep('code')
    } catch (authError) {
      logAuthError('No se pudo enviar el código.', authError)
      setError(t.sendError)
    } finally {
      setBusy(false)
    }
  }

  const submitEmail = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void sendCode()
  }

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { error: authError } = await getSupabaseClient().auth.verifyOtp({
        email: email.trim(),
        token: token.trim(),
        type: 'email',
      })
      if (authError) {
        logAuthError('No se pudo verificar el código.', authError)
        setError(t.verifyError)
      }
    } catch (authError) {
      logAuthError('No se pudo verificar el código.', authError)
      setError(t.verifyError)
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    setBusy(true)
    setError('')
    try {
      const { error: authError } = await getSupabaseClient().auth.signOut({ scope: 'local' })
      if (authError) {
        logAuthError('No se pudo cerrar la sesión.', authError)
        setError(t.signOutError)
        return
      }
      setToken('')
      setStep('email')
    } catch (authError) {
      logAuthError('No se pudo cerrar la sesión.', authError)
      setError(t.signOutError)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="customer-portal">
      <header className="portal-header">
        <div className="portal-header-brand"><img src="/favicon.svg" alt="" /><strong>Clientuyo</strong></div>
      </header>
      <main className="customer-access">
        <section className="portal-panel customer-access-panel">
          <span className="customer-access-icon"><ShieldCheck size={22} /></span>
          <h1>{t.title}</h1>
          {loading ? <p className="real-loading" role="status">{t.loading}</p> : sessionActive ? (
            <div className="customer-access-content">
              <strong className="customer-access-success"><Check size={16} />{t.authenticated}</strong>
              <p>{t.pending}</p>
              <button className="button button-outline" type="button" disabled={busy} onClick={() => void signOut()}>{busy ? t.signingOut : t.signOut}</button>
            </div>
          ) : step === 'email' ? (
            <form className="customer-access-content" onSubmit={submitEmail}>
              <p>{t.intro}</p>
              <label className="setting-field"><span>{t.email}</span><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
              <button className="button button-primary" type="submit" disabled={busy}><Mail size={15} />{busy ? t.sending : t.send}</button>
            </form>
          ) : (
            <form className="customer-access-content" onSubmit={(event) => void verifyCode(event)}>
              <p>{t.codeHint} <strong>{email}</strong>.</p>
              <label className="setting-field"><span>{t.code}</span><input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]+" value={token} onChange={(event) => setToken(event.target.value)} required /></label>
              <button className="button button-primary" type="submit" disabled={busy}>{busy ? t.verifying : t.verify}</button>
              <div className="customer-access-actions">
                <button className="text-button" type="button" disabled={busy} onClick={() => void sendCode()}>{t.resend}</button>
                <button className="text-button" type="button" disabled={busy} onClick={() => { setStep('email'); setToken(''); setError('') }}>{t.changeEmail}</button>
              </div>
            </form>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <p className="customer-access-note">{t.demoNote}</p>
        </section>
      </main>
    </div>
  )
}
