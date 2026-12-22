import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Building2 } from 'lucide-react'
import { getSupabaseClient } from './supabase'
import { loadWorkspace, operationError } from './real-data'
import type { WorkspaceData } from './real-data'
import StaffLogin from './StaffLogin'
import RealPlatform from './RealPlatform'
import RealBusiness from './RealBusiness'
import WorkspaceSwitch from './WorkspaceSwitch'

const CustomerCard = lazy(() => import('./CustomerCard'))
const CustomerAccount = lazy(() => import('./CustomerAccount'))
const CampaignUnsubscribe = lazy(() => import('./CampaignUnsubscribe'))

type AuthState = { status: 'loading' } | { status: 'error' } | { status: 'signed-out' } | { status: 'signed-in'; session: Session }
type CustomerProfile = { customer_id: string; business_name: string }

function isCustomerProfile(value: unknown): value is CustomerProfile {
  return typeof value === 'object' && value !== null
    && 'customer_id' in value && typeof value.customer_id === 'string'
    && 'business_name' in value && typeof value.business_name === 'string'
}

function SignedInWorkspace({ session, signOut, authBusy, authError }: { session: Session; signOut: () => void; authBusy: boolean; authError: string }) {
  const [data, setData] = useState<WorkspaceData | null>(null)
  const [loadError, setLoadError] = useState('')
  const [route, setRoute] = useState(window.location.pathname)
  const [customerProfiles, setCustomerProfiles] = useState<CustomerProfile[] | null>(null)

  const refresh = useCallback(async () => {
    const next = await loadWorkspace()
    setData(next)
    setLoadError('')
  }, [])

  useEffect(() => {
    let active = true
    void Promise.all([loadWorkspace(), getSupabaseClient().rpc('get_my_customer_cards')]).then(([next, cards]) => {
      if (cards.error) throw cards.error
      if (!Array.isArray(cards.data) || !cards.data.every(isCustomerProfile)) throw new Error('Invalid customer cards response.')
      if (active) { setData(next); setCustomerProfiles(cards.data) }
    }).catch((error: unknown) => {
      if (active) setLoadError(operationError(error))
    })
    return () => { active = false }
  }, [session.user.id])

  useEffect(() => {
    const syncRoute = () => setRoute(window.location.pathname)
    window.addEventListener('popstate', syncRoute)
    return () => window.removeEventListener('popstate', syncRoute)
  }, [])

  useEffect(() => {
    if (!data || customerProfiles === null || route !== '/') return
    if (customerProfiles.length > 0 && (data.operator || data.businesses.length)) return
    const target = data.operator ? '/plataforma' : data.businesses[0] ? `/negocio/${data.businesses[0].id}` : '/mis-tarjetas'
    if (target) {
      window.history.replaceState({}, '', target)
      setRoute(target)
    }
  }, [data, route, customerProfiles])

  const navigate = (path: string) => {
    window.history.pushState({}, '', path)
    setRoute(path)
  }

  if (loadError && !data) return <div className="customer-portal"><main className="customer-access"><section className="portal-panel customer-access-panel"><h1>No se pudo cargar el acceso</h1><p className="real-error" role="alert">{loadError}</p><button className="button button-outline" type="button" onClick={() => { setLoadError(''); void refresh().catch((error: unknown) => setLoadError(operationError(error))) }}>Reintentar</button><button className="text-button real-inline-link" type="button" disabled={authBusy} onClick={signOut}>Cerrar sesión</button>{authError && <p className="real-error" role="alert">{authError}</p>}</section></main></div>
  if (!data || customerProfiles === null) return <p className="real-loading" role="status">Cargando acceso…</p>

  if (route === '/' && customerProfiles.length > 0 && (data.operator || data.businesses.length > 0)) return <div className="customer-portal"><main className="customer-access"><section className="portal-panel customer-access-panel"><h1>Elige tu espacio</h1><div className="customer-access-content">{data.operator && <button className="button button-outline" type="button" onClick={() => navigate('/plataforma')}>Plataforma</button>}{data.businesses.map((item) => <button className="button button-outline" type="button" key={item.id} onClick={() => navigate(`/negocio/${item.id}`)}>Negocio · {item.name}</button>)}{customerProfiles.map((card) => <a className="button button-primary" href={`/mis-tarjetas/${card.customer_id}`} key={card.customer_id}>Cliente · {card.business_name}</a>)}<a className="text-button" href="/mis-tarjetas">Administrar mis tarjetas</a><button className="text-button" type="button" onClick={signOut}>Cerrar sesión</button></div></section></main></div>

  const businessMatch = /^\/negocio\/([0-9a-f-]+)\/?$/i.exec(route)
  const business = businessMatch
    ? data.businesses.find((item) => item.id === businessMatch[1])
    : !data.operator && (route === '/' || route === '') ? data.businesses[0] : undefined

  const profileName = session.user.user_metadata?.full_name
  const displayName = typeof profileName === 'string' && profileName.trim() ? profileName.trim() : session.user.email ?? ''
  if (business) return <RealBusiness business={business} data={data} userId={session.user.id} email={session.user.email ?? ''} displayName={displayName} refresh={refresh} openPlatform={() => navigate('/plataforma')} signOut={signOut} authBusy={authBusy} authError={authError} />

  if (data.operator && (route === '/' || route === '/plataforma' || route === '/plataforma/')) {
    return <div className="platform-shell"><header className="platform-topbar"><a className="platform-logo" href="/plataforma"><span><Building2 size={19} /></span><strong>Clientuyo</strong></a><div><small>ADMINISTRACIÓN GLOBAL</small><h1>Plataforma</h1></div><span className="platform-badge">{session.user.email}</span><WorkspaceSwitch language="es" inCustomerArea={false} /><button className="button button-outline" type="button" disabled={authBusy} onClick={signOut}>Cerrar sesión</button></header>{authError && <p className="real-error real-global-error" role="alert">{authError}</p>}<RealPlatform data={data} refresh={refresh} /></div>
  }

  return <div className="customer-portal"><main className="customer-access"><section className="portal-panel customer-access-panel"><h1>Acceso no disponible</h1><p className="customer-access-note">{data.businesses.length === 0 && !data.operator ? 'Tu cuenta aún no está asignada a un negocio. Contacta con el administrador de Clientuyo.' : 'No tienes acceso a esta página o negocio.'}</p>{data.operator && <button className="button button-outline real-inline-link" type="button" onClick={() => navigate('/plataforma')}>Ir a la plataforma</button>}{!data.operator && data.businesses.length > 0 && <button className="button button-outline real-inline-link" type="button" onClick={() => navigate('/')}>Ir a mi negocio</button>}<button className="text-button real-inline-link" type="button" disabled={authBusy} onClick={signOut}>Cerrar sesión</button>{authError && <p className="real-error" role="alert">{authError}</p>}</section></main></div>
}

export default function RealApp() {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' })
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    try {
      const { data: { subscription } } = getSupabaseClient().auth.onAuthStateChange((_event, session) => {
        setAuth(session ? { status: 'signed-in', session } : { status: 'signed-out' })
      })
      return () => subscription.unsubscribe()
    } catch (error) {
      console.error('Clientuyo: no se pudo iniciar la autenticación.', error instanceof Error ? error.name : 'Unknown error')
      setAuth({ status: 'error' })
    }
  }, [])

  const signOut = async () => {
    setAuthBusy(true)
    setAuthError('')
    try {
      const { error } = await getSupabaseClient().auth.signOut({ scope: 'local' })
      if (error) {
        console.error('Clientuyo: no se pudo cerrar la sesión.', error.name)
        setAuthError('No se pudo cerrar la sesión. Inténtalo de nuevo.')
      } else {
        window.history.replaceState({}, '', '/')
      }
    } catch (error) {
      console.error('Clientuyo: no se pudo cerrar la sesión.', error instanceof Error ? error.name : 'Unknown error')
      setAuthError('No se pudo cerrar la sesión. Inténtalo de nuevo.')
    } finally {
      setAuthBusy(false)
    }
  }

  if (/^\/baja\/?$/.test(window.location.pathname)) return <Suspense fallback={<p className="real-loading" role="status">Cargando…</p>}><CampaignUnsubscribe /></Suspense>
  if (/^\/cliente(?:\/|$)/.test(window.location.pathname)) return <Suspense fallback={<p className="real-loading" role="status">Cargando tarjeta…</p>}><CustomerCard /></Suspense>
  if (auth.status === 'loading') return <p className="real-loading" role="status">Comprobando sesión…</p>
  if (auth.status === 'error') return <p className="real-error" role="alert">No se pudo iniciar Supabase. Revisa la configuración y recarga la página.</p>
  if (auth.status === 'signed-out') return <StaffLogin />
  const pathname = window.location.pathname
  const registration = /^\/registro\/([0-9a-f-]{36})\/?$/i.exec(pathname)
  const customerCard = /^\/mis-tarjetas\/([0-9a-f-]{36})\/?$/i.exec(pathname)
  if (customerCard) return <Suspense fallback={<p className="real-loading" role="status">Cargando tarjeta…</p>}><CustomerCard customerId={customerCard[1]} /></Suspense>
  if (registration || /^\/(?:acceso-cliente|mis-tarjetas)\/?$/.test(pathname)) return <Suspense fallback={<p className="real-loading" role="status">Cargando acceso…</p>}><CustomerAccount businessId={registration?.[1]} signOut={() => void signOut()} /></Suspense>
  return <SignedInWorkspace key={auth.session.user.id} session={auth.session} signOut={() => void signOut()} authBusy={authBusy} authError={authError} />
}
