import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import CustomerForm from './CustomerForm'
import BusinessItemForm from './BusinessItemForm'
import CustomerCardLink from './CustomerCardLink'
import VisitRewardHistory from './VisitRewardHistory'
import PointRewardHistory from './PointRewardHistory'
import { getSupabaseClient } from './supabase'
import { operationError } from './real-data'
import { loadActivity, loadRewards, loadVisitRewardProgram, summarizeVisits } from './business-data'
import { customerQrValue } from './customer-qr'
import type { Customer, Visit, Reward, PointRewardRedemption, VisitRewardProgram } from './business-data'
import type { Branch, Business, BusinessLanguage } from './real-data'
import type { CSSProperties } from 'react'

export type BusinessSection = 'customers' | 'visits' | 'loyalty' | 'campaigns'
type Campaign = { id: string; name: string; description: string }
type Rows = { customers: Customer[]; visits: Visit[]; rewards: Reward[]; campaigns: Campaign[]; pointRedemptions: PointRewardRedemption[] }

const words = {
  es: {
    loading: 'Cargando datos…',
    empty: 'No hay registros en esta sección.',
    customer: 'Cliente',
    visits: 'Visitas',
    points: 'Puntos',
    date: 'Fecha',
    spend: 'Gasto',
    reward: 'Recompensa',
    required: 'Puntos necesarios',
    campaign: 'Campaña',
    status: 'Estado',
    draft: 'Borrador · sin envío',
    restricted: 'Solo el administrador del negocio puede consultar campañas.',
    viewCard: 'Ver tarjeta',
    cardTitle: 'Vista interna del cliente',
    cardNotice: 'Puntos y QR del cliente. El enlace abre su tarjeta personal.',
    noReward: 'Sin recompensa por puntos',
    close: 'Cerrar',
    add: 'Nuevo cliente',
    addReward: 'Nueva recompensa por puntos',
    editReward: 'Editar',
    visitRewardManaged: 'Clientuyo configura el único premio por visitas de este negocio.',
    saved: 'Cliente guardado.',
    itemSaved: 'Registro guardado.',
    refreshError: 'Se guardó el registro, pero no se pudo actualizar la lista. Recarga la página.',
    qr: 'QR de identificación',
    pointsRedeemHint: 'El personal puede canjear puntos al escanear el QR del cliente.',
    pointHistory: 'Canjes recientes de puntos',
    noPointHistory: 'Este cliente todavía no ha canjeado puntos.',
    registrationTitle: 'QR de registro para clientes',
    registrationHint: 'Muestra este QR para que el cliente inicie sesión y se registre en tu negocio.',
    registrationLocal: 'En localhost el enlace solo funciona en este ordenador. Usa la aplicación publicada para compartirlo.',
    campaignsPending: 'Clientuyo gestiona las campañas. El envío automático aún no está disponible.',
    visitReward: 'Premio por visitas',
    visitRewardRule: 'Se cuentan las visitas ya registradas. El canje no descuenta puntos.',
    redeem: 'Canjear recompensa',
    needsBranch: 'Agrega una sucursal para canjear recompensas.',
    noPointsRewards: 'No hay recompensas por puntos.',
  },
  de: {
    loading: 'Daten werden geladen…',
    empty: 'In diesem Bereich gibt es noch keine Einträge.',
    customer: 'Kunde',
    visits: 'Besuche',
    points: 'Punkte',
    date: 'Datum',
    spend: 'Ausgaben',
    reward: 'Prämie',
    required: 'Benötigte Punkte',
    campaign: 'Kampagne',
    status: 'Status',
    draft: 'Entwurf · kein Versand',
    restricted: 'Nur Geschäftsadministratoren können Kampagnen ansehen.',
    viewCard: 'Karte ansehen',
    cardTitle: 'Interne Kundenansicht',
    cardNotice: 'Punkte und QR-Code des Kunden. Der Link öffnet die persönliche Karte.',
    noReward: 'Keine Punkteprämie',
    close: 'Schließen',
    add: 'Neuer Kunde',
    addReward: 'Neue Punkteprämie',
    editReward: 'Bearbeiten',
    visitRewardManaged: 'Clientuyo verwaltet die einzige Besuchsprämie dieses Geschäfts.',
    saved: 'Kunde gespeichert.',
    itemSaved: 'Eintrag gespeichert.',
    refreshError: 'Der Eintrag wurde gespeichert, aber die Liste konnte nicht aktualisiert werden. Bitte lade die Seite neu.',
    qr: 'QR-Code zur Identifikation',
    pointsRedeemHint: 'Das Personal kann Punkte beim Scannen des Kunden-QR-Codes einlösen.',
    pointHistory: 'Letzte Punkteeinlösungen',
    noPointHistory: 'Dieser Kunde hat noch keine Punkte eingelöst.',
    registrationTitle: 'Registrierungs-QR für Kunden',
    registrationHint: 'Zeige diesen QR-Code, damit sich Kunden anmelden und bei deinem Geschäft registrieren können.',
    registrationLocal: 'Der localhost-Link funktioniert nur auf diesem Computer. Verwende die veröffentlichte App zum Teilen.',
    campaignsPending: 'Clientuyo verwaltet die Kampagnen. Der automatische Versand ist noch nicht verfügbar.',
    visitReward: 'Besuchsprämie',
    visitRewardRule: 'Bereits erfasste Besuche zählen mit. Beim Einlösen werden keine Punkte abgezogen.',
    redeem: 'Prämie einlösen',
    needsBranch: 'Füge eine Filiale hinzu, um Prämien einzulösen.',
    noPointsRewards: 'Es gibt noch keine Punkteprämien.',
  },
} satisfies Record<BusinessLanguage, Record<string, string>>

export default function BusinessDataView({ business, branches, section, language, canViewCampaigns, openScanner, activityVersion }: { business: Business; branches: Branch[]; section: BusinessSection; language: BusinessLanguage; canViewCampaigns: boolean; openScanner: () => void; activityVersion: number }) {
  const [rows, setRows] = useState<Rows | null>(null)
  const [error, setError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [visitProgram, setVisitProgram] = useState<VisitRewardProgram | null | undefined>(undefined)
  const [visitProgramError, setVisitProgramError] = useState('')
  const [editingReward, setEditingReward] = useState<Reward | null>(null)
  const businessId = business.id
  const t = words[language]

  useEffect(() => {
    if (section === 'campaigns' && !canViewCampaigns) return
    let active = true
    const load = async () => {
      const client = getSupabaseClient()
      const result: Rows = { customers: [], visits: [], rewards: [], campaigns: [], pointRedemptions: [] }
      if (section === 'customers' || section === 'visits') {
        const activity = await loadActivity(businessId)
        result.customers = activity.customers
        result.visits = activity.visits
        result.pointRedemptions = activity.pointRedemptions
        if (section === 'customers') result.rewards = await loadRewards(businessId)
      } else if (section === 'loyalty') {
        result.rewards = await loadRewards(businessId)
      } else {
        const campaigns = await client.from('campaigns').select('id, name, description').eq('business_id', businessId).order('name').overrideTypes<Campaign[], { merge: false }>()
        if (campaigns.error) throw campaigns.error
        result.campaigns = campaigns.data
      }
      if (active) setRows(result)
    }
    void load().catch((loadError: unknown) => { if (active) setError(operationError(loadError, language)) })
    return () => { active = false }
  }, [businessId, section, language, canViewCampaigns])

  useEffect(() => {
    if (section !== 'loyalty') return
    let active = true
    void loadVisitRewardProgram(businessId).then((program) => {
      if (active) { setVisitProgram(program); setVisitProgramError('') }
    }).catch((loadError: unknown) => { if (active) setVisitProgramError(operationError(loadError, language)) })
    return () => { active = false }
  }, [businessId, section, language])

  if (section === 'campaigns' && !canViewCampaigns) return <p className="real-pending">{t.restricted}</p>
  const names = new Map(rows?.customers.map((customer) => [customer.id, customer.name]))
  const summaries = summarizeVisits(rows?.visits ?? [], rows?.pointRedemptions ?? [])
  const count = rows && (section === 'customers' ? rows.customers.length : section === 'visits' ? rows.visits.length : section === 'loyalty' ? rows.rewards.length : rows.campaigns.length)
  const locale = language === 'de' ? 'de-DE' : 'es-ES'
  const selectedCustomer = rows?.customers.find((customer) => customer.id === selectedCustomerId)
  const selectedPoints = selectedCustomerId ? summaries.get(selectedCustomerId)?.points ?? 0 : 0
  const selectedPointRedemptions = rows?.pointRedemptions.filter((item) => item.customer_id === selectedCustomerId).slice(0, 5) ?? []
  const reward = rows?.rewards[0]

  const recordSaved = async () => {
    setFormOpen(false)
    setSaveError('')
    setNotice('')
    try {
      if (section === 'customers') {
        const activity = await loadActivity(businessId)
        setRows((current) => current && { ...current, ...activity })
      } else if (section === 'loyalty') {
        const rewards = await loadRewards(businessId)
        setRows((current) => current && { ...current, rewards })
        setEditingReward(null)
      }
      setNotice(section === 'customers' ? t.saved : t.itemSaved)
    } catch (refreshError) {
      operationError(refreshError, language)
      setSaveError(t.refreshError)
    }
  }

  return <>
    {section === 'customers' && <section className="panel visit-reward-program">
      <div className="panel-heading"><div><h2>{t.registrationTitle}</h2><p>{t.registrationHint}</p></div></div>
      <div className="portal-qr"><QRCodeSVG value={`${window.location.origin}/registro/${business.id}`} size={150} includeMargin /></div>
      <p className="real-muted">{`${window.location.origin}/registro/${business.id}`}</p>
      {['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) && <p className="real-muted">{t.registrationLocal}</p>}
    </section>}
    {section === 'loyalty' && <section className="panel visit-reward-program">
      <div className="panel-heading"><h2>{t.visitReward}</h2></div>
      {visitProgramError ? <p className="real-error" role="alert">{visitProgramError}</p> : visitProgram === undefined ? <p className="real-muted" role="status">{t.loading}</p> : visitProgram ? <>
        <p><strong>{visitProgram.name}</strong> · {visitProgram.visits_required} {t.visits.toLowerCase()}</p><p className="real-muted">{t.visitRewardRule}</p>
        <button className="button button-primary" type="button" disabled={!branches.length} onClick={openScanner}>{t.redeem}</button>{!branches.length && <p className="real-muted">{t.needsBranch}</p>}
      </> : <p className="real-muted">{t.visitRewardManaged}</p>}
    </section>}
    {!formOpen && (section === 'customers' || (canViewCampaigns && section === 'loyalty')) && <button className="button button-primary real-customer-add" type="button" disabled={!rows} onClick={() => { setSaveError(''); setEditingReward(null); setFormOpen(true) }}>{section === 'customers' ? t.add : t.addReward}</button>}
    {saveError && <p className="real-error" role="alert">{saveError}</p>}
    {section === 'customers' && formOpen && <CustomerForm business={business} onCancel={() => setFormOpen(false)} onSaved={() => void recordSaved()} />}
    {section === 'loyalty' && formOpen && canViewCampaigns && <BusinessItemForm key={editingReward?.id ?? 'new'} business={business} initialReward={editingReward ?? undefined} onCancel={() => { setFormOpen(false); setEditingReward(null) }} onSaved={() => void recordSaved()} />}
    {section === 'loyalty' && <p className="real-muted">{t.pointsRedeemHint}</p>}
    {section === 'campaigns' && <p className="real-pending">{t.campaignsPending}</p>}
    {notice && <p className="platform-notice" role="status">{notice}</p>}
    {error ? <p className="real-error" role="alert">{error}</p> : !rows ? <p className="real-muted" role="status">{t.loading}</p> : !count ? <p className="real-muted">{section === 'loyalty' ? t.noPointsRewards : t.empty}</p> :
      <div className="panel business-data-panel table-scroll"><table className="customer-table">
        {section === 'customers' && <><thead><tr><th>{t.customer}</th><th>{t.visits}</th><th>{t.points}</th><th><span className="sr-only">{t.viewCard}</span></th></tr></thead><tbody>{rows.customers.map((customer) => {
          const summary = summaries.get(customer.id)
          return <tr key={customer.id}><td><div className="customer-identity"><span className="avatar avatar-mint">{customer.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><strong>{customer.name}</strong></div></td><td>{summary?.visits ?? 0}</td><td>{summary?.points ?? 0}</td><td><button className="text-button" type="button" onClick={() => setSelectedCustomerId(customer.id)}>{t.viewCard}</button></td></tr>
        })}</tbody></>}
        {section === 'visits' && <><thead><tr><th>{t.customer}</th><th>{t.date}</th><th>{t.spend}</th><th>{t.points}</th></tr></thead><tbody>{rows.visits.map((visit) => <tr key={visit.id}><td>{names.get(visit.customer_id)}</td><td>{new Date(`${visit.visit_date}T00:00:00`).toLocaleDateString(locale)}</td><td>{Number(visit.spend).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td><td>{visit.points}</td></tr>)}</tbody></>}
        {section === 'loyalty' && <><thead><tr><th>{t.reward}</th><th>{t.required}</th>{canViewCampaigns && <th><span className="sr-only">{t.editReward}</span></th>}</tr></thead><tbody>{rows.rewards.map((reward) => <tr key={reward.id}><td>{reward.name}</td><td>{reward.points_required}</td>{canViewCampaigns && <td><button className="text-button" type="button" onClick={() => { setEditingReward(reward); setSaveError(''); setFormOpen(true) }}>{t.editReward}</button></td>}</tr>)}</tbody></>}
        {section === 'campaigns' && <><thead><tr><th>{t.campaign}</th><th>{t.status}</th></tr></thead><tbody>{rows.campaigns.map((campaign) => <tr key={campaign.id}><td><strong>{campaign.name}</strong><br />{campaign.description}</td><td>{t.draft}</td></tr>)}</tbody></>}
      </table></div>}
    {selectedCustomer && <section className="panel business-card-panel" aria-label={t.cardTitle}>
      <div className="panel-heading"><div><h2>{t.cardTitle}</h2><p>{t.cardNotice}</p></div><button className="text-button" type="button" onClick={() => setSelectedCustomerId(null)}>{t.close}</button></div>
      <div className="loyalty-card-preview" style={{ '--card-primary': business.card_color } as CSSProperties}>
        <div className="loyalty-card-top"><span className="loyalty-logo">✳</span><span>{business.name}</span><span className="loyalty-tag">CLIENTUYO</span></div>
        <div className="loyalty-card-main"><p>{selectedCustomer.name}</p><strong>{selectedPoints} <span>{t.points}</span></strong></div>
        <div className="loyalty-card-footer"><span>{reward?.name ?? t.noReward}</span><span>{reward ? `${selectedPoints} / ${reward.points_required}` : '—'}</span></div>
      </div>
      <section className="portal-point-history"><strong>{t.pointHistory}</strong>{selectedPointRedemptions.length ? selectedPointRedemptions.map((item) => <div className="portal-activity-item" key={item.id}><span className="activity-dot activity-points"><span aria-hidden="true">−</span></span><span><strong>{item.reward_name}</strong><small>{new Date(item.created_at).toLocaleString(locale)}</small></span><b>−{item.points_spent} {t.points}</b></div>) : <p className="portal-empty">{t.noPointHistory}</p>}</section>
      <div className="portal-qr" aria-label={t.qr}><QRCodeSVG value={customerQrValue(business.id, selectedCustomer.id)} size={150} /></div>
      {canViewCampaigns && <CustomerCardLink key={selectedCustomer.id} businessId={business.id} customerId={selectedCustomer.id} language={language} />}
    </section>}
    {section === 'loyalty' && visitProgram && <VisitRewardHistory business={business} branches={branches} version={activityVersion} />}
    {section === 'loyalty' && <PointRewardHistory business={business} branches={branches} version={activityVersion} />}
  </>
}
