import { lazy, Suspense, useState } from 'react'
import { Building2, Gift, LayoutDashboard, Megaphone, Menu, QrCode, Settings2, UsersRound } from 'lucide-react'
import BusinessEditor from './BusinessEditor'
import RealOverview from './RealOverview'
import type { BusinessSection } from './BusinessDataView'
import type { Business, BusinessLanguage, WorkspaceData } from './real-data'

const BusinessDataView = lazy(() => import('./BusinessDataView'))
const RegisterVisit = lazy(() => import('./RegisterVisit'))

const words = {
  es: {
    workspace: 'ESPACIO DE TRABAJO',
    overview: 'Resumen',
    customers: 'Clientes',
    visits: 'Visitas',
    loyalty: 'Fidelización',
    campaigns: 'Campañas',
    signOut: 'Cerrar sesión',
    platform: 'Plataforma',
    settings: 'Configuración',
    settingsIntro: 'Gestiona la identidad y las sucursales de tu negocio.',
    select: 'Cambiar negocio',
    openMenu: 'Abrir menú',
    closeMenu: 'Cerrar menú',
  },
  de: {
    workspace: 'ARBEITSBEREICH',
    overview: 'Übersicht',
    customers: 'Kunden',
    visits: 'Besuche',
    loyalty: 'Treueprogramm',
    campaigns: 'Kampagnen',
    signOut: 'Abmelden',
    platform: 'Plattform',
    settings: 'Einstellungen',
    settingsIntro: 'Verwalte die Identität und Filialen deines Geschäfts.',
    select: 'Geschäft wechseln',
    openMenu: 'Menü öffnen',
    closeMenu: 'Menü schließen',
  },
} satisfies Record<BusinessLanguage, Record<string, string>>

type Props = {
  business: Business
  data: WorkspaceData
  userId: string
  email: string
  displayName: string
  refresh: () => Promise<void>
  openBusiness: (id: string) => void
  openPlatform: () => void
  signOut: () => void
  authBusy: boolean
  authError: string
}

export default function RealBusiness({ business, data, userId, email, displayName, refresh, openBusiness, openPlatform, signOut, authBusy, authError }: Props) {
  const t = words[business.language]
  const membership = data.memberships.find((member) => member.business_id === business.id && member.user_id === userId)
  const canEdit = data.operator || membership?.role === 'admin'
  const [menuOpen, setMenuOpen] = useState(false)
  const [section, setSection] = useState<'overview' | 'settings' | BusinessSection>('overview')
  const [visitOpen, setVisitOpen] = useState(false)
  const [activityVersion, setActivityVersion] = useState(0)
  const branches = data.branches.filter((branch) => branch.business_id === business.id)
  const sections = [
    { id: 'overview', label: t.overview, icon: LayoutDashboard },
    { id: 'customers', label: t.customers, icon: UsersRound },
    { id: 'visits', label: t.visits, icon: QrCode },
    { id: 'loyalty', label: t.loyalty, icon: Gift },
    { id: 'campaigns', label: t.campaigns, icon: Megaphone },
    { id: 'settings', label: t.settings, icon: Settings2 },
  ] as const
  const sectionName = sections.find((item) => item.id === section)?.label ?? t.overview

  return (
    <div className="app-shell real-business">
      {menuOpen && <button className="sidebar-scrim" type="button" aria-label={t.closeMenu} onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <a className="brand" href="/"><img className="brand-mark" src="/favicon.svg" alt="" /><span className="brand-name">clientuyo</span></a>
        <div className="workspace-label">{t.workspace}</div>
        {data.businesses.length > 1
          ? <label className="real-business-switch"><span className="sr-only">{t.select}</span><select value={business.id} onChange={(event) => { setMenuOpen(false); setVisitOpen(false); openBusiness(event.target.value) }}>{data.businesses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          : <div className="location-switcher"><span className="location-icon"><Building2 size={17} /></span><span className="location-copy"><strong>{business.name}</strong></span></div>}
        <nav className="primary-nav" aria-label={t.workspace}>
          {sections.map((item) => <button className={`nav-item ${section === item.id ? 'nav-item-active' : ''}`} type="button" key={item.id} aria-current={section === item.id ? 'page' : undefined} onClick={() => { setSection(item.id); setMenuOpen(false) }}><item.icon size={18} /><span>{item.label}</span></button>)}
        </nav>
        <div className="sidebar-bottom">
          {data.operator && <button className="nav-item" type="button" onClick={openPlatform}><Building2 size={18} />{t.platform}</button>}
          <a className="nav-item" href="/mis-tarjetas"><Gift size={18} />{business.language === 'de' ? 'Meine Karten' : 'Mis tarjetas'}</a>
          <div className="real-sidebar-user">{email}</div>
          <button className="nav-item" type="button" disabled={authBusy} onClick={signOut}>{t.signOut}</button>
        </div>
      </aside>
      <main className="main-area">
        <div className="topbar"><button className="icon-button mobile-menu" type="button" aria-label={t.openMenu} onClick={() => setMenuOpen(true)}><Menu size={19} /></button><div className="breadcrumb"><span>{business.name}</span><span className="breadcrumb-slash">/</span><strong>{sectionName}</strong></div><button className="button button-outline real-mobile-logout" type="button" disabled={authBusy} onClick={signOut}>{t.signOut}</button></div>
        <div className="page-content">
          {authError && <p className="real-error" role="alert">{authError}</p>}
          {section === 'overview' ? <RealOverview key={`${business.id}:${business.language}:${activityVersion}`} business={business} branches={branches} displayName={displayName} openCustomers={() => setSection('customers')} openVisit={() => setVisitOpen(true)} /> : section === 'settings' ? <>
            <div className="page-heading"><div><p className="eyebrow">{business.name}</p><h1>{t.settings}</h1><p className="heading-subtitle">{t.settingsIntro}</p></div></div>
            <BusinessEditor business={business} branches={branches} canEdit={canEdit} operator={data.operator} language={business.language} refresh={refresh} />
          </> : <>
            <div className="page-heading"><div><p className="eyebrow">{business.name}</p><h1>{sectionName}</h1></div></div>
            <Suspense fallback={<p className="real-loading" role="status">{business.language === 'de' ? 'Wird geladen…' : 'Cargando…'}</p>}><BusinessDataView key={`${business.id}:${section}:${business.language}`} business={business} branches={branches} section={section} language={business.language} canViewCampaigns={canEdit} openScanner={() => setVisitOpen(true)} activityVersion={activityVersion} /></Suspense>
          </>}
        </div>
      </main>
      {visitOpen && <Suspense fallback={<p className="real-loading" role="status">{business.language === 'de' ? 'Wird geladen…' : 'Cargando…'}</p>}><RegisterVisit business={business} branches={branches} userId={userId} onClose={() => setVisitOpen(false)} onSaved={() => setActivityVersion((version) => version + 1)} /></Suspense>}
    </div>
  )
}
