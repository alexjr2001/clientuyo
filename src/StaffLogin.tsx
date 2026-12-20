import { useState } from 'react'
import type { FormEvent } from 'react'
import { LockKeyhole } from 'lucide-react'
import { getSupabaseClient } from './supabase'
import type { BusinessLanguage } from './real-data'

const words = {
  es: {
    title: 'Inicia sesión',
    intro: 'Accede con tu correo y contraseña o con un código.',
    email: 'Correo electrónico',
    password: 'Contraseña',
    submit: 'Entrar',
    loading: 'Iniciando sesión…',
    error: 'No se pudo iniciar sesión. Revisa tus datos e inténtalo de nuevo.',
    customer: '¿Eres cliente? Accede a tu tarjeta',
    useCode: 'Entrar con código', usePassword: 'Entrar con contraseña', sendCode: 'Enviar código',
    code: 'Código recibido', verify: 'Verificar código', codeSent: 'Introduce el código que enviamos a tu correo.',
    codeError: 'No se pudo enviar o verificar el código. Inténtalo de nuevo.',
  },
  de: {
    title: 'Anmelden',
    intro: 'Melde dich mit Passwort oder einem E-Mail-Code an.',
    email: 'E-Mail-Adresse',
    password: 'Passwort',
    submit: 'Anmelden',
    loading: 'Anmeldung läuft…',
    error: 'Die Anmeldung ist fehlgeschlagen. Prüfe deine Angaben und versuche es erneut.',
    customer: 'Du bist Kunde? Zum Kartenzugang',
    useCode: 'Mit Code anmelden', usePassword: 'Mit Passwort anmelden', sendCode: 'Code senden',
    code: 'Erhaltener Code', verify: 'Code bestätigen', codeSent: 'Gib den Code aus deiner E-Mail ein.',
    codeError: 'Der Code konnte nicht gesendet oder bestätigt werden. Bitte versuche es erneut.',
  },
} satisfies Record<BusinessLanguage, Record<string, string>>

export default function StaffLogin() {
  const [language, setLanguage] = useState<BusinessLanguage>('es')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [method, setMethod] = useState<'password' | 'code'>('code')
  const [codeSent, setCodeSent] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const t = words[language]

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const client = getSupabaseClient()
      const result = method === 'password'
        ? await client.auth.signInWithPassword({ email: email.trim(), password })
        : codeSent
          ? await client.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })
          : await client.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } })
      const authError = result.error
      if (authError) {
        console.error('Clientuyo: inicio de sesión fallido.', authError.name, authError.status)
        setError(method === 'code' ? t.codeError : t.error)
      } else if (method === 'code' && !codeSent) {
        setCodeSent(true)
      }
    } catch (authError) {
      console.error('Clientuyo: inicio de sesión fallido.', authError instanceof Error ? authError.name : 'Unknown error')
      setError(t.error)
    } finally {
      setPassword('')
      setBusy(false)
    }
  }

  return (
    <div className="customer-portal">
      <header className="portal-header">
        <div className="portal-header-brand"><img src="/favicon.svg" alt="" /><strong>Clientuyo</strong></div>
        <label className="real-language"><span className="sr-only">Idioma / Sprache</span><select value={language} onChange={(event) => setLanguage(event.target.value === 'de' ? 'de' : 'es')}><option value="es">Español</option><option value="de">Deutsch</option></select></label>
      </header>
      <main className="customer-access">
        <section className="portal-panel customer-access-panel">
          <span className="customer-access-icon"><LockKeyhole size={22} /></span>
          <h1>{t.title}</h1>
          <form className="customer-access-content" onSubmit={(event) => void signIn(event)}>
            <p>{codeSent && method === 'code' ? t.codeSent : t.intro}</p>
            <label className="setting-field"><span>{t.email}</span><input type="email" autoComplete="username" value={email} onChange={(event) => { setEmail(event.target.value); setCodeSent(false) }} required /></label>
            {method === 'password' ? <label className="setting-field"><span>{t.password}</span><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label> : codeSent && <label className="setting-field"><span>{t.code}</span><input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} required /></label>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button button-primary" type="submit" disabled={busy}>{busy ? t.loading : method === 'password' ? t.submit : codeSent ? t.verify : t.sendCode}</button>
            <button className="text-button" type="button" disabled={busy} onClick={() => { setMethod(method === 'password' ? 'code' : 'password'); setCodeSent(false); setError('') }}>{method === 'password' ? t.useCode : t.usePassword}</button>
          </form>
        </section>
      </main>
    </div>
  )
}
