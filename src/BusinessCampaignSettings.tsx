import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Cake, Check, Clock3, Mail } from 'lucide-react'
import { businessImageUrl } from './business-images'
import { getSupabaseClient } from './supabase'
import { operationError } from './real-data'
import type { Business, BusinessLanguage } from './real-data'

type CampaignType = 'inactivity' | 'birthday'
type CampaignSetting = {
  id: string
  business_id: string
  campaign_type: CampaignType
  is_active: boolean
  delay_days: number
  reward_description: string
  valid_for_days: number
  email_subject: string
  email_preheader: string
  email_body: string
  email_button_text: string
  email_button_url: string | null
}

const campaignTypes: CampaignType[] = ['inactivity', 'birthday']

const copy = {
  es: {
    title: 'Campañas automáticas',
    intro: 'Configura las dos campañas disponibles para este negocio.',
    warning: 'El envío automático requiere que Clientuyo configure el servicio de campañas.',
    consent: 'Solo se enviará a clientes que hayan aceptado recibir comunicaciones comerciales.',
    active: 'Campaña activa',
    inactive: 'Campaña inactiva',
    days: 'Días sin visita antes de enviar',
    birthdayDays: 'Días antes del cumpleaños (0 = el mismo día)',
    reward: 'Premio para el cliente',
    validFor: 'Vigencia del premio (días)',
    subject: 'Asunto del correo',
    preheader: 'Texto de vista previa',
    body: 'Mensaje',
    buttonText: 'Texto del botón',
    buttonDestination: 'El botón lleva al cliente a sus cupones disponibles.',
    save: 'Guardar cambios',
    saved: 'Campaña guardada.',
    loading: 'Cargando campañas…',
    emailPreview: 'Vista previa del correo',
    availableFields: 'Puedes usar {{nombre}}, {{negocio}} y {{premio}}. El diseño y las imágenes del negocio se aplican automáticamente.',
    noButton: 'Sin botón',
    inactivity: 'Inactividad',
    inactivityDescription: 'Invita a volver a clientes que no han visitado el negocio.',
    birthday: 'Cumpleaños',
    birthdayDescription: 'Envía un mensaje relacionado con el cumpleaños del cliente.',
    saving: 'Guardando…',
  },
  de: {
    title: 'Automatische Kampagnen',
    intro: 'Konfiguriere die zwei verfügbaren Kampagnen für dieses Geschäft.',
    warning: 'Der automatische Versand muss von Clientuyo eingerichtet werden.',
    consent: 'E-Mails werden nur an Kunden mit Marketingeinwilligung gesendet.',
    active: 'Kampagne aktiv',
    inactive: 'Kampagne inaktiv',
    days: 'Tage ohne Besuch bis zum Versand',
    birthdayDays: 'Tage vor dem Geburtstag (0 = am Geburtstag)',
    reward: 'Prämie für den Kunden',
    validFor: 'Gültigkeit der Prämie (Tage)',
    subject: 'Betreff',
    preheader: 'Vorschautext',
    body: 'Nachricht',
    buttonText: 'Schaltflächentext',
    buttonDestination: 'Die Schaltfläche führt zu den verfügbaren Gutscheinen des Kunden.',
    save: 'Änderungen speichern',
    saved: 'Kampagne gespeichert.',
    loading: 'Kampagnen werden geladen…',
    emailPreview: 'E-Mail-Vorschau',
    availableFields: '{{nombre}}, {{negocio}} und {{premio}} können verwendet werden. Design und Geschäftsbilder werden automatisch angewendet.',
    noButton: 'Ohne Schaltfläche',
    inactivity: 'Inaktivität',
    inactivityDescription: 'Lade Kunden zurück, die das Geschäft länger nicht besucht haben.',
    birthday: 'Geburtstag',
    birthdayDescription: 'Sende eine Nachricht zum Geburtstag des Kunden.',
    saving: 'Wird gespeichert…',
  },
} satisfies Record<BusinessLanguage, Record<string, string>>

function isCampaignSetting(value: unknown): value is CampaignSetting {
  if (typeof value !== 'object' || value === null) return false
  const row = value as Record<string, unknown>
  return typeof row.id === 'string'
    && typeof row.business_id === 'string'
    && campaignTypes.includes(row.campaign_type as CampaignType)
    && typeof row.is_active === 'boolean'
    && typeof row.delay_days === 'number'
    && typeof row.reward_description === 'string'
    && typeof row.valid_for_days === 'number'
    && typeof row.email_subject === 'string'
    && typeof row.email_preheader === 'string'
    && typeof row.email_body === 'string'
    && typeof row.email_button_text === 'string'
    && (typeof row.email_button_url === 'string' || row.email_button_url === null)
}

export default function BusinessCampaignSettings({ business, language }: { business: Business; language: BusinessLanguage }) {
  const [settings, setSettings] = useState<CampaignSetting[] | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState<CampaignType | null>(null)
  const t = copy[language]

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const { data, error: loadError } = await getSupabaseClient()
          .from('business_campaign_settings')
          .select('id, business_id, campaign_type, is_active, delay_days, reward_description, valid_for_days, email_subject, email_preheader, email_body, email_button_text, email_button_url')
          .eq('business_id', business.id)
          .order('campaign_type')
          .overrideTypes<CampaignSetting[], { merge: false }>()
        if (loadError) throw loadError
        if (data.length !== campaignTypes.length || !data.every(isCampaignSetting)
          || campaignTypes.some((type) => !data.some((row) => row.campaign_type === type))) {
          throw new Error('The fixed campaign settings are incomplete.')
        }
        if (active) {
          setSettings(data)
          setError('')
        }
      } catch (loadError) {
        if (active) setError(operationError(loadError, language))
      }
    })()
    return () => { active = false }
  }, [business.id, language])

  const update = (type: CampaignType, changes: Partial<CampaignSetting>) => {
    setSettings((current) => current?.map((setting) =>
      setting.campaign_type === type ? { ...setting, ...changes } : setting,
    ) ?? null)
    setNotice('')
  }

  const save = async (event: FormEvent<HTMLFormElement>, setting: CampaignSetting) => {
    event.preventDefault()
    setSaving(setting.campaign_type)
    setError('')
    setNotice('')
    try {
      const { error: saveError } = await getSupabaseClient()
        .from('business_campaign_settings')
        .update({
          is_active: setting.is_active,
          delay_days: setting.delay_days,
          reward_description: setting.reward_description.trim(),
          valid_for_days: setting.valid_for_days,
          email_subject: setting.email_subject.trim(),
          email_preheader: setting.email_preheader.trim(),
          email_body: setting.email_body.trim(),
          email_button_text: setting.email_button_text.trim(),
        })
        .eq('business_id', business.id)
        .eq('campaign_type', setting.campaign_type)
      if (saveError) throw saveError
      setSettings((current) => current?.map((item) => item.campaign_type === setting.campaign_type
        ? {
          ...item,
          reward_description: setting.reward_description.trim(),
          email_subject: setting.email_subject.trim(),
          email_preheader: setting.email_preheader.trim(),
          email_body: setting.email_body.trim(),
          email_button_text: setting.email_button_text.trim(),
        }
        : item) ?? null)
      setNotice(t.saved)
    } catch (saveError) {
      setError(operationError(saveError, language))
    } finally {
      setSaving(null)
    }
  }

  const getPreview = (text: string, reward: string) => text
    .replace(/{{nombre}}/g, language === 'es' ? 'Sofía' : 'Sofia')
    .replace(/{{negocio}}/g, business.name)
    .replace(/{{premio}}/g, reward)

  const campaignMeta: Record<CampaignType, { title: string; description: string; icon: typeof Clock3; delayLabel: string; min: number; max: number; maxValidFor: number }> = {
    inactivity: { title: t.inactivity, description: t.inactivityDescription, icon: Clock3, delayLabel: t.days, min: 1, max: 365, maxValidFor: 90 },
    birthday: { title: t.birthday, description: t.birthdayDescription, icon: Cake, delayLabel: t.birthdayDays, min: 0, max: 30, maxValidFor: 31 },
  }

  if (error && !settings) return <p className="real-error" role="alert">{error}</p>
  if (!settings) return <p className="real-muted" role="status">{t.loading}</p>

  const logoUrl = businessImageUrl(business.logo_path)
  const coverUrl = businessImageUrl(business.card_image_path)

  return (
    <div className="business-campaigns">
      <section className="panel business-campaigns-intro">
        <div className="panel-heading"><div><h2>{t.title}</h2><p>{t.intro}</p></div></div>
        <p className="real-pending">{t.warning}</p>
        <p className="real-muted">{t.consent}</p>
      </section>
      {notice && <p className="platform-notice" role="status"><Check size={15} />{notice}</p>}
      {error && <p className="real-error" role="alert">{error}</p>}
      {settings.map((setting) => {
        const meta = campaignMeta[setting.campaign_type]
        const Icon = meta.icon
        const busy = saving !== null
        return (
          <form className="panel business-campaign-editor" key={setting.id} onSubmit={(event) => void save(event, setting)}>
            <div className="business-campaign-heading">
              <span className="business-campaign-icon"><Icon size={18} /></span>
              <div><h2>{meta.title}</h2><p>{meta.description}</p></div>
              <label className="business-campaign-toggle">
                <input type="checkbox" checked={setting.is_active} disabled={busy} onChange={(event) => update(setting.campaign_type, { is_active: event.target.checked })} />
                <span>{setting.is_active ? t.active : t.inactive}</span>
              </label>
            </div>
            <div className="business-campaign-fields">
              <label className="setting-field"><span>{meta.delayLabel}</span><input type="number" min={meta.min} max={meta.max} step={1} value={setting.delay_days} disabled={busy} onChange={(event) => update(setting.campaign_type, { delay_days: Number(event.target.value) })} required /></label>
              <label className="setting-field"><span>{t.reward}</span><input value={setting.reward_description} maxLength={300} disabled={busy} onChange={(event) => update(setting.campaign_type, { reward_description: event.target.value })} required /></label>
              <label className="setting-field"><span>{t.validFor}</span><input type="number" min={1} max={meta.maxValidFor} step={1} value={setting.valid_for_days} disabled={busy} onChange={(event) => update(setting.campaign_type, { valid_for_days: Number(event.target.value) })} required /></label>
              <label className="setting-field"><span>{t.subject}</span><input value={setting.email_subject} maxLength={200} disabled={busy} onChange={(event) => update(setting.campaign_type, { email_subject: event.target.value })} required /></label>
              <label className="setting-field"><span>{t.preheader}</span><input value={setting.email_preheader} maxLength={250} disabled={busy} onChange={(event) => update(setting.campaign_type, { email_preheader: event.target.value })} /></label>
              <label className="setting-field business-campaign-body"><span>{t.body}</span><textarea value={setting.email_body} rows={5} maxLength={5000} disabled={busy} onChange={(event) => update(setting.campaign_type, { email_body: event.target.value })} required /></label>
              <label className="setting-field"><span>{t.buttonText}</span><input value={setting.email_button_text} maxLength={80} disabled={busy} onChange={(event) => update(setting.campaign_type, { email_button_text: event.target.value })} /></label>
            </div>
            <p className="real-muted">{t.availableFields}</p>
            <p className="real-muted">{t.buttonDestination}</p>
            <section className="business-email-preview" aria-label={t.emailPreview}>
              <div className="business-email-preview-brand">{logoUrl ? <img src={logoUrl} alt="" /> : <span>{business.name.slice(0, 1).toUpperCase()}</span>}<strong>{business.name}</strong></div>
              {coverUrl && <img className="business-email-preview-cover" src={coverUrl} alt="" />}
              <div className="business-email-preview-copy">
                <small>{getPreview(setting.email_preheader, setting.reward_description)}</small>
                <h3>{getPreview(setting.email_subject, setting.reward_description)}</h3>
                <strong className="business-email-preview-reward">{setting.reward_description}</strong>
                <p>{getPreview(setting.email_body, setting.reward_description)}</p>
                <span className="business-email-preview-button">{setting.email_button_text || (language === 'de' ? 'Meine Gutscheine' : 'Ver mis cupones')}</span>
              </div>
            </section>
            <div className="business-campaign-actions"><button className="button button-primary" type="submit" disabled={busy}><Mail size={15} />{saving === setting.campaign_type ? t.saving : t.save}</button></div>
          </form>
        )
      })}
    </div>
  )
}
