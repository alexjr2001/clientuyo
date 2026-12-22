import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, CalendarDays, Gift, Plus, Store, UsersRound } from 'lucide-react'
import { operationError } from './real-data'
import { businessImageUrl } from './business-images'
import { loadActivity, summarizeVisits } from './business-data'
import { formatRelativeDay } from './relative-date'
import type { Branch, Business, BusinessLanguage } from './real-data'

const words = {
  es: {
    hello: 'Hola',
    intro: 'Aquí tienes lo que está pasando con tu negocio.',
    register: 'Registrar visita',
    registerPending: 'Agrega una sucursal para registrar visitas.',
    space: 'Tu espacio de fidelización',
    photoPending: 'Foto del negocio pendiente',
    loading: 'Cargando actividad…',
    customers: 'Clientes totales',
    monthVisits: 'Visitas este mes',
    returnRate: 'Tasa de retorno',
    redeemed: 'Premios canjeados',
    pending: 'Pendiente',
    activity: 'Actividad de visitas',
    byMonth: 'Visitas por mes',
    months: 'Últimos 6 meses',
    frequent: 'Clientes frecuentes',
    frequentSubtitle: 'Quienes más vuelven',
    all: 'Ver todos',
    visits: 'visitas',
    recent: 'Actividad de clientes',
    recentSubtitle: 'Últimas visitas de clientes',
    customer: 'Cliente',
    lastVisit: 'Última visita',
    points: 'Puntos',
    empty: 'Este negocio todavía no tiene clientes.',
    noFrequent: 'Aún no hay visitas registradas.',
    visit: 'visita',
    noVisit: 'Sin visitas',
  },
  de: {
    hello: 'Hallo',
    intro: 'Das passiert gerade in deinem Geschäft.',
    register: 'Besuch erfassen',
    registerPending: 'Füge eine Filiale hinzu, um Besuche zu erfassen.',
    space: 'Dein Treueprogramm',
    photoPending: 'Geschäftsfoto ausstehend',
    loading: 'Aktivität wird geladen…',
    customers: 'Kunden gesamt',
    monthVisits: 'Besuche diesen Monat',
    returnRate: 'Rückkehrrate',
    redeemed: 'Eingelöste Prämien',
    pending: 'Ausstehend',
    activity: 'Besuchsaktivität',
    byMonth: 'Besuche pro Monat',
    months: 'Letzte 6 Monate',
    frequent: 'Stammkunden',
    frequentSubtitle: 'Wer am häufigsten wiederkommt',
    all: 'Alle anzeigen',
    visits: 'Besuche',
    recent: 'Kundenaktivität',
    recentSubtitle: 'Letzte Kundenbesuche',
    customer: 'Kunde',
    lastVisit: 'Letzter Besuch',
    points: 'Punkte',
    empty: 'Dieses Geschäft hat noch keine Kunden.',
    noFrequent: 'Es wurden noch keine Besuche erfasst.',
    visit: 'Besuch',
    noVisit: 'Keine Besuche',
  },
} satisfies Record<BusinessLanguage, Record<string, string>>

type Activity = Awaited<ReturnType<typeof loadActivity>>

export default function RealOverview({ business, branches, displayName, openCustomers, openVisit }: { business: Business; branches: Branch[]; displayName: string; openCustomers: () => void; openVisit: () => void }) {
  const [activity, setActivity] = useState<Activity | null>(null)
  const [error, setError] = useState('')
  const t = words[business.language]
  const locale = business.language === 'de' ? 'de-DE' : 'es-ES'
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: business.language === 'de' ? 'Europe/Berlin' : 'America/Bogota',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date())
  const year = Number(dateParts.find((part) => part.type === 'year')?.value)
  const month = Number(dateParts.find((part) => part.type === 'month')?.value)
  const day = Number(dateParts.find((part) => part.type === 'day')?.value)
  const now = new Date(year, month - 1, day, 12)

  useEffect(() => {
    let active = true
    void loadActivity(business.id).then((result) => {
      if (active) setActivity(result)
    }).catch((loadError: unknown) => {
      if (active) setError(operationError(loadError, business.language))
    })
    return () => { active = false }
  }, [business.id, business.language])

  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    return { key, label: date.toLocaleDateString(locale, { month: 'short' }).replace(/\.$/, ''), count: activity?.visits.filter((visit) => visit.visit_date.startsWith(key)).length ?? 0 }
  })
  const currentMonthVisits = months[5].count
  const chartMax = Math.max(1, ...months.map((month) => month.count))
  const summaries = summarizeVisits(activity?.visits ?? [], activity?.pointRedemptions ?? [])
  const customers = activity?.customers.map((customer) => {
    const summary = summaries.get(customer.id)
    return { ...customer, visits: summary?.visits ?? 0, points: summary?.points ?? 0, lastVisit: summary?.lastVisit }
  }) ?? []
  const frequent = customers.filter((customer) => customer.visits > 0).sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name)).slice(0, 3)
  const recent = [...customers].sort((a, b) => (b.lastVisit ?? '').localeCompare(a.lastVisit ?? '')).slice(0, 4)
  const metricValue = (value: number) => activity ? value.toLocaleString(locale) : '—'
  const initials = (name: string) => name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()
  const logo = businessImageUrl(business.logo_path)

  return <>
    <div className="page-heading">
      <div><p className="eyebrow">{now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>{t.hello}{displayName ? `, ${displayName}` : ''}<span className="hello-spark">✳</span></h1><p className="heading-subtitle">{t.intro}</p></div>
      <div className="real-overview-action"><button className="button button-primary" type="button" disabled={!branches.length} title={!branches.length ? t.registerPending : undefined} onClick={openVisit}><Plus size={17} />{t.register}</button>{!branches.length && <small>{t.registerPending}</small>}</div>
    </div>
    <section className="business-summary-brand">
      {logo ? <img src={logo} alt="" /> : <span className="business-summary-placeholder" aria-label={t.photoPending}><Store size={22} /></span>}
      <div><small>{branches.map((branch) => branch.name).join(' · ')}</small><strong>{business.name}</strong><span>{t.space}</span>{!logo && <span>{t.photoPending}</span>}</div>
    </section>
    {error && <p className="real-error" role="alert">{error}</p>}
    {!activity && !error && <p className="real-muted" role="status">{t.loading}</p>}
    <section className="metrics-grid">
      {[
        { label: t.customers, value: metricValue(customers.length), icon: UsersRound, detail: '' },
        { label: t.monthVisits, value: metricValue(currentMonthVisits), icon: CalendarDays, detail: '' },
        { label: t.returnRate, value: '—', icon: ArrowUpRight, detail: t.pending },
        { label: t.redeemed, value: metricValue((activity?.visitRedemptions.length ?? 0) + (activity?.pointRedemptions.length ?? 0)), icon: Gift, detail: '' },
      ].map((metric) => <article className="metric-card" key={metric.label}><div className="metric-top"><span className="metric-icon"><metric.icon size={17} /></span></div><p className="metric-label">{metric.label}</p><strong className="metric-value">{metric.value}</strong><small className="metric-detail">{metric.detail}</small></article>)}
    </section>
    <section className="dashboard-grid">
      <div className="panel activity-panel">
        <div className="panel-heading"><div><h2>{t.activity}</h2><p>{t.byMonth}</p></div><span className="select-button">{t.months}</span></div>
        {activity ? <div className="chart-area" role="img" aria-label={`${t.byMonth}: ${months.map((month) => `${month.label} ${month.count}`).join(', ')}`}>
          <div className="chart-y-labels"><span>{chartMax}</span><span>0</span></div>
          <div className="chart-main"><div className="chart-grid-lines"><i /><i /><i /><i /><i /></div><div className="bar-list">{months.map((month, index) => <div className="bar-column" key={month.key}><div className="bar-track">{month.count > 0 && <span className={`bar-fill ${index === 5 ? 'bar-current' : ''}`} style={{ height: `${month.count / chartMax * 100}%` }} title={`${month.label}: ${month.count}`} />}</div><small>{month.label}</small></div>)}</div></div>
        </div> : <p className="real-muted real-chart-empty">{error || t.loading}</p>}
        <div className="chart-legend"><span /><small>{t.visits}</small></div>
      </div>
      <div className="panel frequent-panel">
        <div className="panel-heading"><div><h2>{t.frequent}</h2><p>{t.frequentSubtitle}</p></div><button className="icon-button tiny-button" type="button" aria-label={t.all} onClick={openCustomers}><ArrowRight size={16} /></button></div>
        <div className="frequent-list">{activity && frequent.length === 0 && <p className="real-muted">{t.noFrequent}</p>}{frequent.map((customer, index) => <div className="frequent-customer" key={customer.id}><span className={`rank rank-${index + 1}`}>{index + 1}</span><span className="avatar avatar-mint">{initials(customer.name)}</span><span className="frequent-copy"><strong>{customer.name}</strong><small>{customer.visits} {customer.visits === 1 ? t.visit : t.visits}</small></span><span className="frequent-points">{customer.points}<small> pts</small></span></div>)}</div>
      </div>
    </section>
    <section className="panel customers-panel">
      <div className="panel-heading customer-panel-heading"><div><h2>{t.recent}</h2><p>{t.recentSubtitle}</p></div><button className="text-button" type="button" onClick={openCustomers}>{t.all}<ArrowRight size={15} /></button></div>
      {activity && recent.length === 0 ? <p className="real-muted">{t.empty}</p> : activity && <div className="table-scroll"><table className="customer-table"><thead><tr><th>{t.customer}</th><th>{t.lastVisit}</th><th>{t.visits}</th><th>{t.points}</th></tr></thead><tbody>{recent.map((customer) => <tr key={customer.id}><td><div className="customer-identity"><span className="avatar avatar-mint">{initials(customer.name)}</span><strong>{customer.name}</strong></div></td><td>{customer.lastVisit ? <time dateTime={customer.lastVisit} title={new Date(`${customer.lastVisit}T00:00:00`).toLocaleDateString(locale)}>{formatRelativeDay(customer.lastVisit, now, locale)}</time> : t.noVisit}</td><td>{customer.visits}</td><td>{customer.points}</td></tr>)}</tbody></table></div>}
    </section>
  </>
}
