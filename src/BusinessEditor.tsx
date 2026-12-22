import { useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, CSSProperties, FormEvent } from 'react'
import { Building2, Check, ImagePlus, Plus, Sparkles, Upload, X } from 'lucide-react'
import { businessImageUrl, isBusinessImage, readBusinessImage, removeBusinessImage, uploadBusinessImage } from './business-images'
import { getSupabaseClient } from './supabase'
import { operationError } from './real-data'
import type { Branch, Business, BusinessLanguage } from './real-data'

const words = {
  es: {
    identity: 'Identidad del negocio',
    name: 'Nombre del negocio',
    language: 'Idioma',
    color: 'Color de la tarjeta',
    save: 'Guardar cambios',
    saved: 'Cambios guardados.',
    branches: 'Sucursales',
    branchName: 'Nombre de la sucursal',
    addBranch: 'Agregar sucursal',
    added: 'Sucursal agregada.',
    empty: 'Este negocio todavía no tiene sucursales.',
    logo: 'Foto o logo del negocio',
    cardImage: 'Imagen de la tarjeta',
    uploadImage: 'Subir imagen',
    removeImage: 'Quitar imagen',
    imageHelp: 'PNG, JPG o WebP · máximo 2 MB.',
    invalidImage: 'Elige una imagen PNG, JPG o WebP de hasta 2 MB.',
    preview: 'Vista previa de la tarjeta',
    previewHint: 'Así verán tus clientes la tarjeta de visitas.',
    sampleCustomer: 'Nombre del cliente',
    sampleReward: 'Café gratis',
    digitalCard: 'Tarjeta digital',
    progress: 'Progreso de visitas',
    progressColor: 'Color de círculos y barra de progreso',
    refreshError: 'Se guardó el cambio, pero no se pudo actualizar la pantalla. Recarga para comprobarlo.',
  },
  de: {
    identity: 'Geschäftsidentität',
    name: 'Geschäftsname',
    language: 'Sprache',
    color: 'Kartenfarbe',
    save: 'Änderungen speichern',
    saved: 'Änderungen gespeichert.',
    branches: 'Filialen',
    branchName: 'Name der Filiale',
    addBranch: 'Filiale hinzufügen',
    added: 'Filiale hinzugefügt.',
    empty: 'Dieses Geschäft hat noch keine Filialen.',
    logo: 'Geschäftsfoto oder Logo',
    cardImage: 'Kartenbild',
    uploadImage: 'Bild hochladen',
    removeImage: 'Bild entfernen',
    imageHelp: 'PNG, JPG oder WebP · maximal 2 MB.',
    invalidImage: 'Wähle ein PNG-, JPG- oder WebP-Bild bis 2 MB.',
    preview: 'Kartenvorschau',
    previewHint: 'So sehen deine Kunden die Besuchskarte.',
    sampleCustomer: 'Name des Kunden',
    sampleReward: 'Kaffee gratis',
    digitalCard: 'Digitale Karte',
    progress: 'Besuchsfortschritt',
    progressColor: 'Farbe für Kreise und Fortschrittsbalken',
    refreshError: 'Die Änderung wurde gespeichert, aber die Ansicht konnte nicht aktualisiert werden. Bitte lade die Seite neu.',
  },
} satisfies Record<BusinessLanguage, Record<string, string>>

type Props = {
  business: Business
  branches: Branch[]
  canEdit: boolean
  operator: boolean
  language: BusinessLanguage
  refresh: () => Promise<void>
}

export default function BusinessEditor({ business, branches, canEdit, operator, language, refresh }: Props) {
  const [name, setName] = useState(business.name)
  const [businessLanguage, setBusinessLanguage] = useState<BusinessLanguage>(business.language)
  const [cardColor, setCardColor] = useState(business.card_color)
  const [cardAccentColor, setCardAccentColor] = useState(business.card_accent_color)
  const [logoPath, setLogoPath] = useState<string | null>(business.logo_path)
  const [cardImagePath, setCardImagePath] = useState<string | null>(business.card_image_path)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [cardImageFile, setCardImageFile] = useState<File | null>(null)
  const [branchName, setBranchName] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const t = words[language]
  const logoPreview = useImagePreview(logoFile, logoPath)
  const cardImagePreview = useImagePreview(cardImageFile, cardImagePath)

  useEffect(() => {
    setName(business.name)
    setBusinessLanguage(business.language)
    setCardColor(business.card_color)
    setCardAccentColor(business.card_accent_color)
    setLogoPath(business.logo_path)
    setCardImagePath(business.card_image_path)
    setLogoFile(null)
    setCardImageFile(null)
    setBranchName('')
    setNotice('')
    setError('')
  }, [business.id, business.name, business.language, business.card_color, business.card_accent_color, business.logo_path, business.card_image_path])

  const run = async (action: () => Promise<void>, success: string) => {
    setBusy(true)
    setNotice('')
    setError('')
    let saved = false
    try {
      await action()
      saved = true
      await refresh()
      setNotice(success)
    } catch (actionError) {
      if (saved) {
        console.error('Clientuyo: no se pudo actualizar la vista después de guardar.')
        setError(t.refreshError)
      } else {
        setError(operationError(actionError, language))
      }
    } finally {
      setBusy(false)
    }
  }

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void run(async () => {
      const uploadedPaths: string[] = []
      let nextLogoPath = logoPath
      let nextCardImagePath = cardImagePath
      try {
        if (logoFile) {
          nextLogoPath = await uploadBusinessImage(business.id, 'logo', logoFile)
          uploadedPaths.push(nextLogoPath)
        }
        if (cardImageFile) {
          nextCardImagePath = await uploadBusinessImage(business.id, 'card', cardImageFile)
          uploadedPaths.push(nextCardImagePath)
        }
        const updates = operator
          ? { name: name.trim(), card_color: cardColor, card_accent_color: cardAccentColor, language: businessLanguage, logo_path: nextLogoPath, card_image_path: nextCardImagePath }
          : { name: name.trim(), card_color: cardColor, card_accent_color: cardAccentColor, logo_path: nextLogoPath, card_image_path: nextCardImagePath }
        const { error: saveError } = await getSupabaseClient().from('businesses').update(updates).eq('id', business.id).select('id').single()
        if (saveError) throw saveError
      } catch (saveError) {
        await Promise.all(uploadedPaths.map(async (path) => {
          try {
            await removeBusinessImage(path)
          } catch (cleanupError) {
            console.error('Clientuyo: no se pudo retirar una imagen que no llegó a guardarse.', cleanupError instanceof Error ? cleanupError.name : 'Unknown error')
          }
        }))
        throw saveError
      }
      const replacedPaths = [
        business.logo_path && business.logo_path !== nextLogoPath ? business.logo_path : null,
        business.card_image_path && business.card_image_path !== nextCardImagePath ? business.card_image_path : null,
      ].filter((path): path is string => typeof path === 'string')
      await Promise.all(replacedPaths.map(async (path) => {
        try {
          await removeBusinessImage(path)
        } catch (cleanupError) {
          console.error('Clientuyo: no se pudo retirar la imagen reemplazada.', cleanupError instanceof Error ? cleanupError.name : 'Unknown error')
        }
      }))
    }, t.saved)
  }

  const chooseImage = (kind: 'logo' | 'card') => (event: ChangeEvent<HTMLInputElement>) => {
    const file = readBusinessImage(event)
    if (!file) return
    if (!isBusinessImage(file)) {
      window.alert(t.invalidImage)
      return
    }
    if (kind === 'logo') setLogoFile(file)
    else setCardImageFile(file)
  }

  const addBranch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void run(async () => {
      const { error: insertError } = await getSupabaseClient().from('branches').insert({ business_id: business.id, name: branchName.trim() }).select('id').single()
      if (insertError) throw insertError
      setBranchName('')
    }, t.added)
  }

  return (
    <div className="real-editor">
      {notice && <p className="platform-notice" role="status"><Check size={15} />{notice}</p>}
      {error && <p className="real-error" role="alert">{error}</p>}
      {canEdit && (
        <section className="platform-panel">
          <div className="platform-section-heading"><span><Building2 size={17} /></span><div><h2>{t.identity}</h2></div></div>
          <form className="platform-brand-form" onSubmit={save}>
            <div className="platform-brand-fields">
              <label><span>{t.name}</span><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} /></label>
              {operator && <label><span>{t.language}</span><select value={businessLanguage} onChange={(event) => setBusinessLanguage(event.target.value === 'de' ? 'de' : 'es')}><option value="es">Español</option><option value="de">Deutsch</option></select></label>}
              <label className="platform-color-field"><span>{t.color}</span><input type="color" value={cardColor} onChange={(event) => setCardColor(event.target.value)} /></label>
              <label className="platform-color-field"><span>{t.progressColor}</span><input type="color" value={cardAccentColor} onChange={(event) => setCardAccentColor(event.target.value)} /></label>
            </div>
            <div className="platform-image-grid">
              <BusinessImagePicker label={t.logo} help={t.imageHelp} upload={t.uploadImage} remove={t.removeImage} path={logoPath} file={logoFile} onChange={chooseImage('logo')} onRemove={() => { setLogoFile(null); setLogoPath(null) }} />
              <BusinessImagePicker label={t.cardImage} help={t.imageHelp} upload={t.uploadImage} remove={t.removeImage} path={cardImagePath} file={cardImageFile} onChange={chooseImage('card')} onRemove={() => { setCardImageFile(null); setCardImagePath(null) }} />
            </div>
            <section className="business-card-live-preview" aria-label={t.preview}>
              <div><h3>{t.preview}</h3><p>{t.previewHint}</p></div>
              <article className="portal-loyalty-card" style={{ '--card-primary': cardColor, '--card-accent': cardAccentColor, backgroundImage: cardImagePreview ? `linear-gradient(90deg, ${cardColor}f2, ${cardColor}ad), url(${cardImagePreview})` : undefined } as CSSProperties}>
                <div className="portal-card-brand">{logoPreview ? <img src={logoPreview} alt="" /> : <span className="portal-business-mark"><Sparkles size={16} /></span>}<span>{name.trim() || business.name}</span><small>{t.digitalCard}</small></div>
                <p>{t.sampleCustomer}</p><strong className="portal-reward-name">{t.sampleReward}</strong>
                <div className="portal-stickers" aria-label={`${t.progress}: 4/10`}><div>{Array.from({ length: 10 }, (_, index) => <span className={index < 4 ? 'portal-sticker-filled' : ''} key={index}>{index < 4 ? <Check size={12} /> : index + 1}</span>)}</div></div>
                <div className="portal-progress-copy"><span>{t.progress}</span><b>4 / 10</b></div>
                <div className="portal-progress-bar"><span style={{ width: '40%' }} /></div>
                <div className="portal-card-bottom"><span>{language === 'de' ? 'Punktestand' : 'Saldo de puntos'}</span><b>24 pts</b></div>
              </article>
            </section>
            <button className="button button-primary real-start" type="submit" disabled={busy}><Check size={15} />{t.save}</button>
          </form>
        </section>
      )}
      <section className="platform-panel">
        <div className="platform-section-heading"><span><Building2 size={17} /></span><div><h2>{t.branches}</h2></div></div>
        {branches.length ? <ul className="real-branch-list">{branches.map((branch) => <li key={branch.id}>{branch.name}</li>)}</ul> : <p className="real-muted">{t.empty}</p>}
        {canEdit && <form className="platform-form real-branch-form" onSubmit={addBranch}>
          <label><span>{t.branchName}</span><input value={branchName} onChange={(event) => setBranchName(event.target.value)} required maxLength={100} /></label>
          <button className="button button-primary" type="submit" disabled={busy}><Plus size={15} />{t.addBranch}</button>
        </form>}
      </section>
    </div>
  )
}

function BusinessImagePicker({ label, help, upload, remove, path, file, onChange, onRemove }: { label: string; help: string; upload: string; remove: string; path: string | null; file: File | null; onChange: (event: ChangeEvent<HTMLInputElement>) => void; onRemove: () => void }) {
  const preview = useImagePreview(file, path)
  return <div className="platform-image-control">
    <div className="platform-image-preview">{preview ? <img src={preview} alt="" /> : <Upload size={19} />}</div>
    <div>
      <strong>{label}</strong><small>{help}</small>
      <label className="button button-outline"><ImagePlus size={14} />{upload}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={onChange} /></label>
      {(path || file) && <button className="platform-remove-image" type="button" onClick={onRemove}><X size={12} />{remove}</button>}
    </div>
  </div>
}

function useImagePreview(file: File | null, path: string | null): string | undefined {
  const preview = useMemo(() => file ? URL.createObjectURL(file) : businessImageUrl(path), [file, path])
  useEffect(() => () => {
    if (file && preview) URL.revokeObjectURL(preview)
  }, [file, preview])
  return preview
}
