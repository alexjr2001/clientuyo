import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { Check, Clock3, CreditCard, Gift, QrCode, Sparkles, UserRound, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { customerQrValue } from './customer-qr'
import { getSupabaseClient } from './supabase'
import { businessImageUrl } from './business-images'
import WorkspaceSwitch from './WorkspaceSwitch'
import ProfileAvatar from './ProfileAvatar'
import type { BusinessLanguage } from './real-data'

type Card = {
  business_id: string
  customer_id: string
  business_name: string
  business_language: BusinessLanguage
  card_color: string
  card_accent_color: string
  logo_path: string | null
  card_image_path: string | null
  customer_name: string
  visits_total: number
  points: number
  last_visit: string | null
  reward_name: string | null
  visits_required: number | null
  rewards_available: number | null
}
type PointReward = { reward_id: string; reward_name: string; points_required: number; points_remaining: number }
type PointRedemption = { reward_name: string; points_spent: number; redeemed_at: string }
type CardState = { status: 'loading' | 'invalid' | 'error' } | { status: 'ready'; card: Card; pointRewards: PointReward[]; pointHistory: PointRedemption[] }

function parseRows<T>(value: unknown, isRow: (item: unknown) => item is T): T[] {
  if (!Array.isArray(value) || !value.every(isRow)) throw new Error('Supabase returned an invalid customer-card history.')
  return value
}

function isPointReward(value: unknown): value is PointReward {
  if (typeof value !== 'object' || value === null) return false
  return 'reward_id' in value && typeof value.reward_id === 'string'
    && 'reward_name' in value && typeof value.reward_name === 'string'
    && 'points_required' in value && typeof value.points_required === 'number'
    && Number.isSafeInteger(value.points_required) && value.points_required > 0
    && 'points_remaining' in value && typeof value.points_remaining === 'number'
    && Number.isSafeInteger(value.points_remaining) && value.points_remaining >= 0
}

function isPointRedemption(value: unknown): value is PointRedemption {
  if (typeof value !== 'object' || value === null) return false
  return 'reward_name' in value && typeof value.reward_name === 'string'
    && 'points_spent' in value && typeof value.points_spent === 'number'
    && Number.isSafeInteger(value.points_spent) && value.points_spent > 0
    && 'redeemed_at' in value && typeof value.redeemed_at === 'string'
}

const words = {
  es: {
    welcome: '¡Hola', subtitle: 'Tu próxima visita te acerca a una recompensa.', card: 'Tarjeta digital',
    points: 'Saldo de puntos', visits: 'Visitas acumuladas', available: 'Premios disponibles', progress: 'Progreso de visitas',
    pointRewards: 'Recompensas por puntos', pointRedeemHint: 'Pide al personal que escanee tu QR para canjear una recompensa.', readyToRedeem: 'Disponible para canjear',
    pointsRemaining: 'Puntos restantes', pointHistory: 'Canjes de puntos', pointsUsed: 'puntos usados', noPointRewards: 'Este negocio aún no ofrece recompensas por puntos.',
    noPointHistory: 'Aún no has canjeado puntos.',
    noProgram: 'Este negocio aún no tiene un premio por visitas.', profile: 'Tu perfil', activity: 'Tu actividad',
    lastVisit: 'Última visita', noVisits: 'Todavía no tienes visitas registradas.', qr: 'QR personal',
    qrHint: 'Muestra este código al personal.', reward: 'Recompensas disponibles', noReward: 'Aún no tienes premios disponibles.',
    showReward: 'Mostrar recompensa', showHint: 'Muestra este QR al empleado para que confirme el canje.',
    close: 'Cerrar', refresh: 'Actualizar', loading: 'Cargando tu tarjeta…',
    invalid: 'Este enlace no es válido o ha sido revocado.', error: 'No se pudo cargar la tarjeta. Inténtalo de nuevo.',
  },
  de: {
    welcome: 'Hallo', subtitle: 'Mit deinem nächsten Besuch bist du deiner Prämie näher.', card: 'Digitale Karte',
    points: 'Punktestand', visits: 'Besuche gesamt', available: 'Verfügbare Prämien', progress: 'Besuchsfortschritt',
    pointRewards: 'Punkteprämien', pointRedeemHint: 'Bitte das Personal, deinen QR-Code für die Einlösung zu scannen.', readyToRedeem: 'Einlösbar',
    pointsRemaining: 'Fehlende Punkte', pointHistory: 'Punkteeinlösungen', pointsUsed: 'eingelöste Punkte', noPointRewards: 'Dieses Geschäft bietet noch keine Punkteprämien an.',
    noPointHistory: 'Du hast noch keine Punkte eingelöst.',
    noProgram: 'Dieses Geschäft hat noch keine Besuchsprämie eingerichtet.', profile: 'Dein Profil', activity: 'Deine Aktivität',
    lastVisit: 'Letzter Besuch', noVisits: 'Es wurden noch keine Besuche erfasst.', qr: 'Persönlicher QR-Code',
    qrHint: 'Zeige diesen Code dem Personal.', reward: 'Verfügbare Prämien', noReward: 'Du hast noch keine Prämie verfügbar.',
    showReward: 'Prämie zeigen', showHint: 'Zeige diesen QR-Code dem Personal zur Bestätigung.',
    close: 'Schließen', refresh: 'Aktualisieren', loading: 'Deine Karte wird geladen…',
    invalid: 'Dieser Link ist ungültig oder wurde widerrufen.', error: 'Die Karte konnte nicht geladen werden. Bitte versuche es erneut.',
  },
} satisfies Record<BusinessLanguage, Record<string, string>>

export default function CustomerCard({ customerId }: { customerId?: string }) {
  const [hash, setHash] = useState(window.location.hash)
  const [reload, setReload] = useState(0)
  const [state, setState] = useState<CardState>({ status: 'loading' })
  const [showReward, setShowReward] = useState(false)

  useEffect(() => {
    const changed = () => { setShowReward(false); setState({ status: 'loading' }); setHash(window.location.hash) }
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') setReload((value) => value + 1)
    }
    document.addEventListener('visibilitychange', refresh)
    const timer = window.setInterval(refresh, 60000)
    return () => { document.removeEventListener('visibilitychange', refresh); window.clearInterval(timer) }
  }, [])

  useEffect(() => {
    let active = true
    const token = customerId ?? hash.slice(1)
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) {
      setState({ status: 'invalid' })
      return () => { active = false }
    }
    void (async () => {
      const client = getSupabaseClient()
      const { data, error } = customerId
        ? await client.rpc('get_my_customer_cards').eq('customer_id', customerId).maybeSingle().overrideTypes<Card, { merge: false }>()
        : await client.rpc('get_customer_portal', { p_token: token }).maybeSingle().overrideTypes<Card, { merge: false }>()
      if (error) throw error
      if (active) {
        if (data) {
          const [rewards, history] = await Promise.all([
            customerId ? client.rpc('get_my_customer_point_rewards', { p_customer_id: customerId }) : client.rpc('get_customer_point_rewards', { p_token: token }),
            customerId ? client.rpc('get_my_customer_point_history', { p_customer_id: customerId }) : client.rpc('get_customer_point_history', { p_token: token }),
          ])
          if (rewards.error) throw rewards.error
          if (history.error) throw history.error
          const pointRewards = parseRows<PointReward>(rewards.data, isPointReward)
          const pointHistory = parseRows<PointRedemption>(history.data, isPointRedemption)
          if (active) setState({ status: 'ready', card: data, pointRewards, pointHistory })
        } else {
          setState({ status: 'invalid' })
        }
        if (!data || !data.rewards_available) setShowReward(false)
      }
    })().catch((error: unknown) => {
      console.error('Clientuyo: no se pudo cargar la tarjeta.', error && typeof error === 'object' && 'code' in error ? error.code : 'Unknown error')
      if (active) { setShowReward(false); setState({ status: 'error' }) }
    })
    return () => { active = false }
  }, [hash, reload, customerId])

  if (state.status !== 'ready') {
    const message = state.status === 'loading' ? words.es.loading : state.status === 'invalid' ? words.es.invalid : words.es.error
    return <div className="customer-portal"><header className="portal-header"><div className="portal-header-brand"><img src="/favicon.svg" alt="" /><strong>Clientuyo</strong></div></header><main className="customer-access">    <section className="portal-panel customer-access-panel"><p className={state.status === 'loading' ? 'real-loading' : ''} role={state.status === 'error' ? 'alert' : 'status'}>{message}</p>{state.status === 'error' && <button className="button button-outline real-inline-link" type="button" onClick={() => setReload((value) => value + 1)}>{words.es.refresh}</button>}</section></main></div>
  }

  const { card, pointRewards, pointHistory } = state
  const t = words[card.business_language]
  const target = card.visits_required
  const progress = target ? card.visits_total % target : 0
  const available = card.rewards_available ?? 0
  const locale = card.business_language === 'de' ? 'de-DE' : 'es-ES'
  const lastVisit = card.last_visit ? new Date(`${card.last_visit}T00:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) : null
  const qr = customerQrValue(card.business_id, card.customer_id)
  const logo = businessImageUrl(card.logo_path)
  const cardImage = businessImageUrl(card.card_image_path)

  return <div className="customer-portal">
    <header className="portal-header"><div className="portal-header-brand">{logo ? <img src={logo} alt="" /> : <Sparkles size={16} />}<strong>{card.business_name}</strong></div><div>{customerId && <WorkspaceSwitch language={card.business_language} inCustomerArea />} <button className="text-button" type="button" onClick={() => setReload((value) => value + 1)}>{t.refresh}</button>{customerId && <ProfileAvatar />}</div></header>
    {customerId && <aside className="customer-side-nav" aria-label={card.business_language === 'de' ? 'Kundenbereich' : 'Espacio de cliente'}>
      <a className="customer-side-brand" href="/mis-tarjetas"><Sparkles size={18} /><strong>Clientuyo</strong></a>
      <nav>
        <a className="customer-side-nav-active" href="/mis-tarjetas"><CreditCard size={18} />{card.business_language === 'de' ? 'Meine Karten' : 'Mis tarjetas'}</a>
        <a href="/mis-tarjetas#perfil"><UserRound size={18} />{card.business_language === 'de' ? 'Mein Profil' : 'Mi perfil'}</a>
      </nav>
    </aside>}
    <main className={`portal-content ${customerId ? 'portal-content-with-nav' : ''}`}>
      <div className="portal-welcome"><p>{card.business_name}</p><h1>{t.welcome}, {card.customer_name.split(' ')[0]}</h1><span>{t.subtitle}</span></div>
      <section className="portal-grid">
        <div className="portal-left">
          <article className="portal-loyalty-card" style={{ '--card-primary': card.card_color, '--card-accent': card.card_accent_color, backgroundImage: cardImage ? `linear-gradient(90deg, ${card.card_color}f2, ${card.card_color}ad), url(${cardImage})` : undefined } as CSSProperties}>
            <div className="portal-card-brand">{logo ? <img src={logo} alt="" /> : <span className="portal-business-mark"><Sparkles size={16} /></span>}<span>{card.business_name}</span><small>{t.card}</small></div>
            <p>{card.customer_name}</p><strong className="portal-reward-name">{card.reward_name ?? t.noProgram}</strong>
            {target !== null && <>{target <= 20 && <div className="portal-stickers" aria-label={`${t.progress}: ${progress}/${target}`}><div>{Array.from({ length: target }, (_, index) => <span className={index < progress ? 'portal-sticker-filled' : ''} key={index}>{index < progress ? <Check size={12} /> : index + 1}</span>)}</div></div>}<div className="portal-progress-copy"><span>{t.progress}</span><b>{progress} / {target}</b></div><div className="portal-progress-bar"><span style={{ width: `${progress / target * 100}%` }} /></div></>}
            <div className="portal-card-bottom"><span>{t.points}</span><b>{card.points} pts</b></div>
          </article>
          <section className="portal-panel"><div className="portal-panel-title"><div><h2>{t.profile}</h2><p>{card.customer_name}</p></div><Clock3 size={19} /></div><div className="portal-stat-grid"><div><span>{t.points}</span><strong>{card.points}</strong></div><div><span>{t.visits}</span><strong>{card.visits_total}</strong></div><div><span>{t.available}</span><strong>{available}</strong></div></div></section>
          <section className="portal-panel portal-activity"><div className="portal-panel-title"><div><h2>{t.activity}</h2></div><Clock3 size={18} /></div>{lastVisit ? <div className="portal-activity-item"><span className="activity-dot"><Check size={13} /></span><span><strong>{t.lastVisit}</strong><small>{lastVisit}</small></span></div> : <p className="portal-empty">{t.noVisits}</p>}</section>
          <section className="portal-panel portal-point-panel"><div className="portal-panel-title"><div><h2>{t.pointRewards}</h2><p>{t.pointRedeemHint}</p></div><Gift size={18} /></div>{pointRewards.length ? pointRewards.map((reward) => {
            const remaining = reward.points_remaining
            const progress = reward.points_required - remaining
            return <div className="portal-point-reward" key={reward.reward_id}><div className="portal-point-copy"><strong>{reward.reward_name}</strong><span>{remaining === 0 ? t.readyToRedeem : `${t.pointsRemaining}: ${remaining}`}</span></div><div className="portal-point-progress"><span style={{ width: `${progress / reward.points_required * 100}%` }} /></div><small>{progress} / {reward.points_required} pts</small></div>
          }) : <p className="portal-empty">{t.noPointRewards}</p>}
            <div className="portal-point-history"><strong>{t.pointHistory}</strong>{pointHistory.length ? pointHistory.map((item, index) => <div className="portal-activity-item" key={`${item.redeemed_at}-${index}`}><span className="activity-dot activity-points"><Gift size={12} /></span><span><strong>{item.reward_name}</strong><small>{new Date(item.redeemed_at).toLocaleDateString(locale)}</small></span><b>−{item.points_spent} {t.pointsUsed}</b></div>) : <p className="portal-empty">{t.noPointHistory}</p>}</div>
          </section>
        </div>
        <aside className="portal-right">
          <section className="portal-qr-panel"><div className="portal-qr-heading"><span><QrCode size={18} /></span><div><h2>{t.qr}</h2><p>{t.qrHint}</p></div></div><div className="portal-qr"><QRCodeSVG value={qr} size={180} level="H" includeMargin /></div></section>
          <section className="portal-reward-panel"><span className="reward-icon-large"><Gift size={20} /></span><h2>{t.reward}</h2>{available > 0 ? <><p>{card.reward_name}</p><small>{available} × {card.reward_name}</small><button className="button button-primary" type="button" onClick={() => setShowReward(true)}>{t.showReward}</button></> : <p className="no-reward">{t.noReward}</p>}</section>
        </aside>
      </section>
    </main>
    {showReward && available > 0 && <div className="modal-backdrop" role="presentation"><section className="visit-modal" role="dialog" aria-modal="true" aria-labelledby="customer-reward-title"><div className="modal-heading"><h2 id="customer-reward-title">{card.reward_name}</h2><button className="icon-button" type="button" aria-label={t.close} onClick={() => setShowReward(false)}><X size={19} /></button></div><p className="modal-intro">{t.showHint}</p><div className="portal-qr"><QRCodeSVG value={qr} size={180} level="H" includeMargin /></div><button className="button button-outline" type="button" onClick={() => setShowReward(false)}>{t.close}</button></section></div>}
  </div>
}
