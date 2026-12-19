import { useCallback, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, X } from 'lucide-react'
import { QrScanner } from './Extensions'
import { loadVisitRewardProgress } from './business-data'
import { operationError } from './real-data'
import { getSupabaseClient } from './supabase'
import { parseCustomerQr } from './customer-qr'
import type { VisitRewardProgress } from './business-data'
import type { Branch, Business } from './real-data'

const words = {
  es: {
    title: 'Escanear cliente',
    close: 'Cerrar',
    intro: 'Escanea el QR del cliente para registrar su consumo o reclamar un premio.',
    invalidQr: 'Este QR no pertenece a una tarjeta de este negocio.',
    noCustomer: 'No se encontró el cliente en este negocio.',
    scanAgain: 'Escanear de nuevo',
    identified: 'Cliente identificado',
    branch: 'Sucursal',
    chooseBranch: 'Selecciona una sucursal',
    amount: 'Importe del consumo',
    points: 'Puntos que se añadirán',
    confirm: 'Confirmar visita',
    invalidAmount: 'Introduce un importe mayor que cero con hasta dos decimales.',
    duplicate: 'Este cliente ya tiene una visita registrada hoy en este negocio.',
    saved: 'Visita registrada',
    savedPoints: 'Puntos añadidos',
    redeem: 'Reclamar premio',
    available: 'Premios disponibles',
    noReward: 'Este cliente no tiene un premio por visitas disponible.',
    confirmReward: 'Confirmar canje',
    checkPrevious: 'Comprobar canje anterior',
    rewardSaved: 'Recompensa canjeada',
    noneLeft: 'Este premio ya no está disponible.',
    back: 'Volver al consumo',
    pendingBranch: 'Hay un canje pendiente de confirmar. Selecciona la misma sucursal que antes.',
    storageError: 'No se pudo guardar el intento de canje en este navegador. Comprueba el almacenamiento y vuelve a intentarlo.',
    cleanupError: 'El canje se registró, pero no se pudo actualizar el almacenamiento del navegador.',
  },
  de: {
    title: 'Kunde scannen',
    close: 'Schließen',
    intro: 'Scanne den QR-Code des Kunden, um einen Besuch zu erfassen oder eine Prämie einzulösen.',
    invalidQr: 'Dieser QR-Code gehört nicht zu einer Karte dieses Geschäfts.',
    noCustomer: 'Der Kunde wurde in diesem Geschäft nicht gefunden.',
    scanAgain: 'Erneut scannen',
    identified: 'Kunde identifiziert',
    branch: 'Filiale',
    chooseBranch: 'Filiale auswählen',
    amount: 'Kaufbetrag',
    points: 'Punkte, die hinzugefügt werden',
    confirm: 'Besuch bestätigen',
    invalidAmount: 'Gib einen Betrag größer als null mit höchstens zwei Dezimalstellen ein.',
    duplicate: 'Für diesen Kunden wurde heute bereits ein Besuch in diesem Geschäft erfasst.',
    saved: 'Besuch erfasst',
    savedPoints: 'Punkte hinzugefügt',
    redeem: 'Prämie einlösen',
    available: 'Verfügbare Prämien',
    noReward: 'Dieser Kunde hat keine Besuchsprämie verfügbar.',
    confirmReward: 'Einlösen bestätigen',
    checkPrevious: 'Vorherige Einlösung prüfen',
    rewardSaved: 'Prämie eingelöst',
    noneLeft: 'Diese Prämie ist nicht mehr verfügbar.',
    back: 'Zurück zum Besuch',
    pendingBranch: 'Eine Einlösung muss noch bestätigt werden. Wähle dieselbe Filiale wie zuvor.',
    storageError: 'Der Einlöseversuch konnte nicht im Browser gespeichert werden. Prüfe den Speicher und versuche es erneut.',
    cleanupError: 'Die Einlösung wurde erfasst, aber der Browserspeicher konnte nicht aktualisiert werden.',
  },
} as const

type Customer = { id: string; name: string }
type Result = { visit_id: string; points: number }
type Redemption = { redemption_id: string; redeemed_at: string }
type Pending = { requestId: string; branchId: string }
type Stage = 'scanning' | 'checking' | 'identified' | 'reward' | 'error' | 'visit-saved' | 'reward-saved'

function isPending(value: unknown): value is Pending {
  return typeof value === 'object' && value !== null && 'requestId' in value && typeof value.requestId === 'string'
    && /^[0-9a-f-]{36}$/i.test(value.requestId) && 'branchId' in value && typeof value.branchId === 'string'
}

export default function RegisterVisit({ business, branches, userId, onClose, onSaved }: { business: Business; branches: Branch[]; userId: string; onClose: () => void; onSaved: () => void }) {
  const [stage, setStage] = useState<Stage>('scanning')
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [branchId, setBranchId] = useState(branches.length === 1 ? branches[0].id : '')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [points, setPoints] = useState(0)
  const [progress, setProgress] = useState<VisitRewardProgress | null>(null)
  const [hasPending, setHasPending] = useState(false)
  const [warning, setWarning] = useState('')
  const t = words[business.language]

  const detected = useCallback((value: string) => {
    setStage('checking')
    setError('')
    const customerId = parseCustomerQr(value, business.id)
    if (!customerId) {
      setError(t.invalidQr)
      setStage('error')
      return
    }
    void (async () => {
      try {
        const { data, error: queryError } = await getSupabaseClient().from('customers').select('id, name').eq('business_id', business.id).eq('id', customerId).maybeSingle().overrideTypes<Customer, { merge: false }>()
        if (queryError) throw queryError
        if (!data) {
          setError(t.noCustomer)
          setStage('error')
        } else {
          setCustomer(data)
          setStage('identified')
        }
      } catch (queryError) {
        setError(operationError(queryError, business.language))
        setStage('error')
      }
    })()
  }, [business.id, business.language, t.invalidQr, t.noCustomer])

  const register = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!customer) return
    const normalized = amount.trim().replace(',', '.')
    const value = Number(normalized)
    if (!/^\d+(?:\.\d{1,2})?$/.test(normalized) || value <= 0 || value > 99999999.99) {
      setError(t.invalidAmount)
      return
    }
    setBusy(true)
    setError('')
    try {
      const { data, error: saveError } = await getSupabaseClient().rpc('register_visit', {
        p_business_id: business.id, p_customer_id: customer.id, p_branch_id: branchId, p_spend: value,
      }).single().overrideTypes<Result, { merge: false }>()
      if (saveError) throw saveError
      if (!data) throw new Error('Supabase did not return the recorded visit.')
      setPoints(data.points)
      setStage('visit-saved')
      onSaved()
    } catch (saveError) {
      const duplicate = saveError && typeof saveError === 'object' && 'code' in saveError && saveError.code === '23505'
      setError(duplicate ? t.duplicate : operationError(saveError, business.language))
    } finally {
      setBusy(false)
    }
  }

  const openReward = async () => {
    if (!customer) return
    setBusy(true)
    setError('')
    try {
      const reward = await loadVisitRewardProgress(business.id, customer.id)
      const saved = sessionStorage.getItem(`clientuyo.redemption.${business.id}.${userId}.${customer.id}`)
      if (saved) {
        const pending: unknown = JSON.parse(saved)
        if (!isPending(pending)) throw new Error('Invalid pending redemption.')
        setHasPending(true)
        setBranchId(pending.branchId)
      } else {
        setHasPending(false)
      }
      setProgress(reward)
      setStage('reward')
    } catch (loadError) {
      setError(operationError(loadError, business.language))
    } finally {
      setBusy(false)
    }
  }

  const redeem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!customer || !progress || (progress.available < 1 && !hasPending)) return
    setBusy(true)
    setError('')
    const key = `clientuyo.redemption.${business.id}.${userId}.${customer.id}`
    let requestId: string
    try {
      const saved = sessionStorage.getItem(key)
      if (saved) {
        const pending: unknown = JSON.parse(saved)
        if (!isPending(pending)) throw new Error('Invalid pending redemption.')
        if (pending.branchId !== branchId) {
          setError(t.pendingBranch)
          setBusy(false)
          return
        }
        requestId = pending.requestId
      } else {
        requestId = crypto.randomUUID()
        sessionStorage.setItem(key, JSON.stringify({ requestId, branchId }))
      }
    } catch (storageError) {
      console.error('Clientuyo: no se pudo conservar el canje pendiente.', storageError instanceof Error ? storageError.name : 'Unknown error')
      setError(t.storageError)
      setBusy(false)
      return
    }
    try {
      const { data, error: saveError } = await getSupabaseClient().rpc('redeem_visit_reward', {
        p_business_id: business.id, p_customer_id: customer.id, p_branch_id: branchId, p_request_id: requestId,
      }).single().overrideTypes<Redemption, { merge: false }>()
      if (saveError) throw saveError
      if (!data) throw new Error('Supabase did not return the redemption.')
      setStage('reward-saved')
      onSaved()
      try {
        sessionStorage.removeItem(key)
        setHasPending(false)
      } catch (storageError) {
        console.error('Clientuyo: no se pudo limpiar el canje pendiente.', storageError instanceof Error ? storageError.name : 'Unknown error')
        setWarning(t.cleanupError)
      }
    } catch (saveError) {
      const code = saveError && typeof saveError === 'object' && 'code' in saveError ? saveError.code : ''
      const unavailable = code === 'P0001'
      if (unavailable || code === '22023' || code === '42501') {
        try {
          sessionStorage.removeItem(key)
          setHasPending(false)
          if (unavailable) setProgress(await loadVisitRewardProgress(business.id, customer.id))
        } catch (recoveryError) {
          console.error('Clientuyo: no se pudo actualizar el canje pendiente.', recoveryError instanceof Error ? recoveryError.name : 'Unknown error')
          setError(t.storageError)
          return
        }
      }
      setError(unavailable ? t.noneLeft : operationError(saveError, business.language))
    } finally {
      setBusy(false)
    }
  }

  const reset = () => { setCustomer(null); setAmount(''); setProgress(null); setHasPending(false); setError(''); setStage('scanning') }
  const branchField = <label className="setting-field"><span>{t.branch}</span><select value={branchId} onChange={(event) => setBranchId(event.target.value)} required><option value="">{t.chooseBranch}</option>{branches.map((branch) => <option value={branch.id} key={branch.id}>{branch.name}</option>)}</select></label>

  return <div className="modal-backdrop" role="presentation">
    <section className="visit-modal" role="dialog" aria-modal="true" aria-labelledby="register-visit-title">
      <div className="modal-heading"><div><h2 id="register-visit-title">{t.title}</h2></div><button className="icon-button" type="button" aria-label={t.close} disabled={busy} onClick={onClose}><X size={19} /></button></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {stage === 'scanning' && <><p className="modal-intro">{t.intro}</p><QrScanner language={business.language} onDetected={detected} /></>}
      {stage === 'checking' && <p className="real-muted" role="status">…</p>}
      {stage === 'error' && <button className="button button-outline" type="button" onClick={reset}>{t.scanAgain}</button>}
      {stage === 'identified' && customer && <form className="purchase-form" onSubmit={(event) => void register(event)}>
        <div className="identified-customer"><span className="identified-customer-icon"><Check size={17} /></span><div><small>{t.identified}</small><strong>{customer.name}</strong></div></div>
        {branchField}
        <label className="setting-field"><span>{t.amount}</span><input type="text" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label>
        <p className="points-preview"><span>{t.points}</span><strong>{/^\d+(?:[.,]\d{1,2})?$/.test(amount.trim()) && Number(amount.replace(',', '.')) > 0 ? Math.ceil(Number(amount.replace(',', '.')) / 2) : '—'} pts</strong></p>
        <div className="delete-actions"><button className="button button-outline" type="button" disabled={busy} onClick={reset}>{t.scanAgain}</button><button className="button button-outline" type="button" disabled={busy} onClick={() => void openReward()}>{t.redeem}</button><button className="button button-primary" type="submit" disabled={busy}>{t.confirm}</button></div>
      </form>}
      {stage === 'reward' && customer && <form className="purchase-form" onSubmit={(event) => void redeem(event)}>
        <div className="identified-customer"><span className="identified-customer-icon"><Check size={17} /></span><div><small>{t.identified}</small><strong>{customer.name}</strong></div></div>
        {progress && (progress.available > 0 || hasPending) ? <><p className="points-preview"><span>{t.available}: {progress.reward_name}</span><strong>{progress.available}</strong></p>{branchField}<div className="delete-actions"><button className="button button-outline" type="button" disabled={busy} onClick={() => { setError(''); setStage('identified') }}>{t.back}</button><button className="button button-primary" type="submit" disabled={busy}>{hasPending ? t.checkPrevious : t.confirmReward}</button></div></> : <><p className="real-muted">{t.noReward}</p><button className="button button-outline" type="button" onClick={() => { setError(''); setStage('identified') }}>{t.back}</button></>}
      </form>}
      {stage === 'visit-saved' && <div className="visit-success"><span><Check size={22} /></span><strong>{t.saved}</strong><p>{customer?.name}</p><p className="visit-points-confirmation">+{points} {t.savedPoints}</p><button className="button button-primary" type="button" onClick={onClose}>{t.close}</button></div>}
      {stage === 'reward-saved' && <div className="visit-success"><span><Check size={22} /></span><strong>{t.rewardSaved}</strong><p>{customer?.name} · {progress?.reward_name}</p>{warning && <p className="form-error" role="alert">{warning}</p>}<button className="button button-primary" type="button" onClick={onClose}>{t.close}</button></div>}
    </section>
  </div>
}
