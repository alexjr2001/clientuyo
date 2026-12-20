import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Gift } from 'lucide-react'
import { getSupabaseClient } from './supabase'
import { operationError } from './real-data'
import type { Business } from './real-data'

type VisitRewardProgram = { business_id: string; name: string; visits_required: number }

export default function PlatformVisitRewardEditor({ business, refresh }: { business: Business; refresh: () => Promise<void> }) {
  const [existing, setExisting] = useState<VisitRewardProgram | null>(null)
  const [name, setName] = useState('Café gratis')
  const [visits, setVisits] = useState('10')
  const [loading, setLoading] = useState(true)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    void (async () => {
      const { data, error: loadError } = await getSupabaseClient()
        .from('visit_reward_programs')
        .select('business_id, name, visits_required')
        .eq('business_id', business.id)
        .maybeSingle()
        .overrideTypes<VisitRewardProgram, { merge: false }>()
      if (loadError) throw loadError
      if (active) {
        setExisting(data)
        setName(data?.name ?? 'Café gratis')
        setVisits(String(data?.visits_required ?? 10))
        setReady(true)
      }
    })()
      .catch((loadError: unknown) => {
        if (active) setError(operationError(loadError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [business.id])

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setError('')
    void (async () => {
      let saved = false
      try {
        const client = getSupabaseClient()
        const result = existing
          ? await client.from('visit_reward_programs').update({ name: name.trim(), visits_required: Number(visits) }).eq('business_id', business.id).select('business_id, name, visits_required').single().overrideTypes<VisitRewardProgram, { merge: false }>()
          : await client.from('visit_reward_programs').insert({ business_id: business.id, name: name.trim(), visits_required: Number(visits) }).select('business_id, name, visits_required').single().overrideTypes<VisitRewardProgram, { merge: false }>()
        if (result.error) throw result.error
        setExisting(result.data)
        saved = true
        await refresh()
        setNotice('Premio por visitas guardado.')
      } catch (saveError) {
        const code = saveError && typeof saveError === 'object' && 'code' in saveError ? saveError.code : ''
        setError(saved
          ? 'Se guardó el cambio, pero no se pudo actualizar la pantalla. Recarga para comprobarlo.'
          : code === '42501'
            ? 'Supabase rechazó el cambio. Aplica la migración 20261220030000_manage_loyalty_rewards.sql y comprueba que tu usuario sea operador de Clientuyo.'
            : operationError(saveError))
      } finally {
        setBusy(false)
      }
    })()
  }

  return <section className="platform-panel">
    <div className="platform-section-heading"><span><Gift size={17} /></span><div><h2>Premio por visitas</h2><p>{business.name}</p></div></div>
    <p className="real-muted">Solo Clientuyo puede cambiar este premio. Los negocios nuevos empiezan con “Café gratis” cada 10 visitas. Las visitas ya registradas cuentan para el progreso.</p>
    {notice && <p className="platform-notice" role="status">{notice}</p>}
    {error && <p className="real-error" role="alert">{error}</p>}
    {loading ? <p className="real-muted" role="status">Cargando premio…</p> : ready &&
      <form className="platform-form" onSubmit={save}>
        <label><span>Premio</span><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} /></label>
        <label><span>Visitas necesarias</span><input type="number" value={visits} onChange={(event) => setVisits(event.target.value)} required min="1" max="100000" step="1" /></label>
        <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar premio'}</button>
      </form>}
  </section>
}
