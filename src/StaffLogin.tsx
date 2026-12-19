import { useState } from 'react'
import type { FormEvent } from 'react'
import { LockKeyhole } from 'lucide-react'
import { getSupabaseClient } from './supabase'
import type { BusinessLanguage } from './real-data'

const words = {
  es: {
    title: 'Inicia sesión',
    intro: 'Acceso para administradores y personal.',
    email: 'Correo electrónico',
    password: 'Contraseña',
    submit: 'Entrar',
    loading: 'Iniciando sesión…',
    error: 'No se pudo iniciar sesión. Revisa tus datos e inténtalo de nuevo.',
    customer: '¿Eres cliente? Accede a tu tarjeta',
  },
  de: {
    title: 'Anmelden',
    intro: 'Zugang für Administratoren und Mitarbeitende.',
    email: 'E-Mail-Adresse',
    password: 'Passwort',
    submit: 'Anmelden',
    loading: 'Anmeldung läuft…',
    error: 'Die Anmeldung ist fehlgeschlagen. Prüfe deine Angaben und versuche es erneut.',
    customer: 'Du bist Kunde? Zum Kartenzugang',
  },
} satisfies Record<BusinessLanguage, Record<string, string>>

export default function StaffLogin() {
  const [language, setLanguage] = useState<BusinessLanguage>('es')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const t = words[language]

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { error: authError } = await getSupabaseClient().auth.signInWithPassword({ email: email.trim(), password })
      if (authError) {
        console.error('Clientuyo: inicio de sesión fallido.', authError.name, authError.status)
        setError(t.error)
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
            <p>{t.intro}</p>
            <label className="setting-field"><span>{t.email}</span><input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            <label className="setting-field"><span>{t.password}</span><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button button-primary" type="submit" disabled={busy}>{busy ? t.loading : t.submit}</button>
            <a className="text-button" href="/acceso-cliente">{t.customer}</a>
          </form>
        </section>
      </main>
    </div>
  )
}
