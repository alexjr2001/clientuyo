import { useEffect, useState } from 'react'
import { getSupabaseClient } from './supabase'
import { operationError } from './real-data'
import type { Branch, Business } from './real-data'

type Redemption = { id: string; customer_id: string; reward_name: string; points_spent: number; branch_id: string; recorded_by: string | null; created_at: string }
type Customer = { id: string; name: string }
type History = { redemptions: Redemption[]; customers: Customer[] }

const words = {
  es: { title: 'Últimos canjes por puntos', empty: 'Aún no hay canjes por puntos.', loading: 'Cargando canjes…', unknown: 'Cliente no disponible', customer: 'Cliente', reward: 'Recompensa', points: 'Puntos usados', branch: 'Sucursal', staff: 'Empleado (UID)', date: 'Fecha' },
  de: { title: 'Letzte Punkteprämien-Einlösungen', empty: 'Noch keine Punkteprämien eingelöst.', loading: 'Einlösungen werden geladen…', unknown: 'Kunde nicht verfügbar', customer: 'Kunde', reward: 'Prämie', points: 'Eingelöste Punkte', branch: 'Filiale', staff: 'Mitarbeiter (UID)', date: 'Datum' },
} as const

export default function PointRewardHistory({ business, branches, version }: { business: Business; branches: Branch[]; version: number }) {
  const [history, setHistory] = useState<History | null>(null)
  const [error, setError] = useState('')
  const t = words[business.language]

  useEffect(() => {
    let active = true
    void (async () => {
      const client = getSupabaseClient()
      const result = await client.from('point_reward_redemptions').select('id, customer_id, reward_name, points_spent, branch_id, recorded_by, created_at').eq('business_id', business.id).order('created_at', { ascending: false }).limit(30).overrideTypes<Redemption[], { merge: false }>()
      if (result.error) throw result.error
      const ids = [...new Set(result.data.map((item) => item.customer_id))]
      const customers = ids.length ? await client.from('customers').select('id, name').eq('business_id', business.id).in('id', ids).overrideTypes<Customer[], { merge: false }>() : null
      if (customers?.error) throw customers.error
      if (active) {
        setHistory({ redemptions: result.data, customers: customers?.data ?? [] })
        setError('')
      }
    })().catch((loadError: unknown) => {
      if (active) setError(operationError(loadError, business.language))
    })
    return () => { active = false }
  }, [business.id, business.language, version])

  const names = new Map(history?.customers.map((customer) => [customer.id, customer.name]))
  const branchNames = new Map(branches.map((branch) => [branch.id, branch.name]))
  const locale = business.language === 'de' ? 'de-DE' : 'es-ES'
  return <section className="panel visit-reward-history">
    <div className="panel-heading"><h2>{t.title}</h2></div>
    {error ? <p className="real-error" role="alert">{error}</p> : !history ? <p className="real-muted" role="status">{t.loading}</p> : !history.redemptions.length ? <p className="real-muted">{t.empty}</p> :
      <div className="table-scroll"><table className="customer-table"><thead><tr><th>{t.customer}</th><th>{t.reward}</th><th>{t.points}</th><th>{t.branch}</th><th>{t.staff}</th><th>{t.date}</th></tr></thead><tbody>{history.redemptions.map((item) => <tr key={item.id}><td>{names.get(item.customer_id) ?? t.unknown}</td><td>{item.reward_name}</td><td>{item.points_spent}</td><td>{branchNames.get(item.branch_id)}</td><td>{item.recorded_by ?? '—'}</td><td><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString(locale)}</time></td></tr>)}</tbody></table></div>}
  </section>
}
