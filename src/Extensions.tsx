import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, CSSProperties } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Camera, Check, Clock3, Gift, ImagePlus, Palette, QrCode as QrCodeIcon, RefreshCw, ShieldCheck, Sparkles, Upload, X } from 'lucide-react'

export type AppLanguage = 'es' | 'de'

export type LoyaltyProgram = {
  type: 'visits' | 'points'
  target: number
  rewardName: string
  rewardDescription: string
}

export type BusinessBrand = {
  primaryColor: string
  accentColor: string
  logo?: string
  cover?: string
}

type CustomerView = {
  id: string
  name: string
  email: string
  visits: number
  points: number
  lastPointsEarned: number
  lastVisit: string
}

const words = {
  es: {
    scanning: 'Apunta la cámara trasera al QR de la tarjeta del cliente',
    cameraOpening: 'Abriendo cámara…',
    cameraError: 'No se pudo abrir la cámara. Revisa los permisos del navegador.',
    cameraUnavailable: 'Este navegador no dispone de cámara.',
    switchCamera: 'Cambiar cámara',
    invalidQr: 'El código no pertenece a una tarjeta Clientuyo de este negocio.',
    customerNotFound: 'No encontramos esa tarjeta en este negocio.',
    cameraLabel: 'Escáner QR',
    stopCamera: 'Cerrar cámara',
    cardTitle: 'Mi tarjeta',
    welcome: '¡Hola',
    cardSubtitle: 'Tu próxima visita te acerca a una recompensa.',
    currentProgress: 'Tu progreso',
    visitsProgress: 'Progreso de visitas',
    stickers: 'Tus stickers',
    visitSingular: 'visita',
    visitPlural: 'visitas',
    availableRewards: 'Recompensas disponibles',
    noRewards: 'Sigue sumando visitas para desbloquear tu recompensa.',
    redeem: 'Mostrar recompensa',
    activity: 'Tu actividad',
    recentVisit: 'Visita registrada',
    pointsEarned: 'Puntos ganados',
    qrHint: 'Muestra este código en caja para sumar una visita.',
    loyaltyCard: 'Tarjeta digital',
    back: 'Volver al panel',
    demoAccount: 'Vista de cliente de demostración',
    customerAccess: 'Acceso de clientes',
    businessSettings: 'Personalizar negocio',
    customizeIntro: 'Ajusta la identidad del negocio y el programa que verán tus clientes.',
    brandColors: 'Identidad visual',
    cardColor: 'Color de la tarjeta',
    logoLabel: 'Foto o logo del negocio',
    coverLabel: 'Imagen de la tarjeta',
    uploadImage: 'Subir imagen',
    removeImage: 'Quitar imagen',
    imageHelp: 'PNG, JPG o WebP · máximo 2 MB',
    programSettings: 'Programa de fidelización',
    programType: 'Cómo ganan progreso',
    visitsMode: 'Visitas / sellos',
    pointsMode: 'Puntos',
    target: 'Objetivo para la recompensa',
    rewardName: 'Nombre del premio',
    rewardDescription: 'Descripción del premio',
    cardPreview: 'Vista previa de la tarjeta',
    saveSettings: 'Guardar personalización',
    savedSettings: 'Personalización actualizada en esta demo',
    invalidImage: 'Elige una imagen PNG, JPG o WebP de hasta 2 MB.',
    customerProfile: 'Tu perfil',
    pointsBalance: 'Saldo de puntos',
    visitsBalance: 'Visitas acumuladas',
    progressToReward: 'Progreso hacia tu premio',
    earnedRewards: 'premios listos',
    close: 'Cerrar',
  },
  de: {
    scanning: 'Richte die Rückkamera auf den QR-Code der Kundenkarte',
    cameraOpening: 'Kamera wird geöffnet…',
    cameraError: 'Die Kamera konnte nicht geöffnet werden. Prüfe die Browser-Berechtigungen.',
    cameraUnavailable: 'Dieser Browser hat keinen Kamerazugriff.',
    switchCamera: 'Kamera wechseln',
    invalidQr: 'Der Code gehört nicht zu einer Clientuyo-Karte dieses Geschäfts.',
    customerNotFound: 'Diese Karte wurde in diesem Geschäft nicht gefunden.',
    cameraLabel: 'QR-Scanner',
    stopCamera: 'Kamera schließen',
    cardTitle: 'Meine Karte',
    welcome: 'Hallo',
    cardSubtitle: 'Mit deinem nächsten Besuch bist du deiner Prämie näher.',
    currentProgress: 'Dein Fortschritt',
    visitsProgress: 'Besuchsfortschritt',
    stickers: 'Deine Sticker',
    visitSingular: 'Besuch',
    visitPlural: 'Besuche',
    availableRewards: 'Verfügbare Prämien',
    noRewards: 'Sammle weiter Besuche, um deine Prämie freizuschalten.',
    redeem: 'Prämie zeigen',
    activity: 'Deine Aktivität',
    recentVisit: 'Besuch erfasst',
    pointsEarned: 'Punkte gesammelt',
    qrHint: 'Zeige diesen Code an der Kasse, um einen Besuch zu sammeln.',
    loyaltyCard: 'Digitale Karte',
    back: 'Zurück zum Dashboard',
    demoAccount: 'Kundenansicht — Demo',
    customerAccess: 'Kundenzugang',
    businessSettings: 'Geschäft personalisieren',
    customizeIntro: 'Gestalte das Branding und das Treueprogramm für deine Kunden.',
    brandColors: 'Markenauftritt',
    cardColor: 'Kartenfarbe',
    logoLabel: 'Geschäftsfoto oder Logo',
    coverLabel: 'Kartenbild',
    uploadImage: 'Bild hochladen',
    removeImage: 'Bild entfernen',
    imageHelp: 'PNG, JPG oder WebP · maximal 2 MB',
    programSettings: 'Treueprogramm',
    programType: 'So sammeln Kunden Fortschritt',
    visitsMode: 'Besuche / Stempel',
    pointsMode: 'Punkte',
    target: 'Ziel für die Prämie',
    rewardName: 'Name der Prämie',
    rewardDescription: 'Beschreibung der Prämie',
    cardPreview: 'Kartenvorschau',
    saveSettings: 'Anpassungen speichern',
    savedSettings: 'Anpassungen in dieser Demo aktualisiert',
    invalidImage: 'Wähle ein PNG-, JPG- oder WebP-Bild bis 2 MB.',
    customerProfile: 'Dein Profil',
    pointsBalance: 'Punktestand',
    visitsBalance: 'Besuche gesamt',
    progressToReward: 'Fortschritt zur Prämie',
    earnedRewards: 'Prämien bereit',
    close: 'Schließen',
  },
} satisfies Record<AppLanguage, Record<string, string>>

type QrScannerProps = {
  language: AppLanguage
  onDetected: (value: string) => void
}

export function QrScanner({ language, onDetected }: QrScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [cameraError, setCameraError] = useState('')
  const [cameraStarted, setCameraStarted] = useState(false)
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const t = words[language]

  useEffect(() => {
    let active = true
    let cameraReady = false
    let controls: { stop: () => void } | undefined
    let reported = false
    const startupTimer = window.setTimeout(() => {
      if (active && !cameraReady) setCameraError(t.cameraError)
    }, 8000)
    const startCamera = async () => {
      try {
        const { BrowserQRCodeReader } = await import('@zxing/browser')
        if (!active) return
        const reader = new BrowserQRCodeReader()
        controls = await reader.decodeFromConstraints(
          { audio: false, video: { facingMode: { ideal: facingMode } } },
          videoRef.current ?? undefined,
          (result, error, scannerControls) => {
          controls = scannerControls
          if (!active) {
            scannerControls.stop()
            return
          }
          if (result && !reported) {
            reported = true
            onDetected(result.getText())
          }
          if (error && error.name !== 'NotFoundException' && error.name !== 'ChecksumException' && error.name !== 'FormatException') {
            setCameraError(t.cameraError)
          }
          },
        )
        cameraReady = true
        window.clearTimeout(startupTimer)
        if (!active) controls.stop()
        else {
          setCameraError('')
          setCameraStarted(true)
        }
      } catch (error) {
        if (active) {
          const noCamera = error instanceof Error && ['NotFoundError', 'DevicesNotFoundError'].includes(error.name)
          setCameraError(noCamera ? t.cameraUnavailable : t.cameraError)
        }
      }
    }

    void startCamera()

    return () => {
      active = false
      window.clearTimeout(startupTimer)
      controls?.stop()
    }
  }, [facingMode, onDetected, t.cameraError, t.cameraUnavailable])

  return (
    <div className="qr-scanner">
      <div className="scanner-frame">
        <video ref={videoRef} muted playsInline aria-label={t.cameraLabel} />
        {!cameraStarted && <div className="scanner-placeholder"><Camera size={25} /><span>{cameraError || t.cameraOpening}</span></div>}
        <span className="scan-corner scan-corner-tl" /><span className="scan-corner scan-corner-tr" />
        <span className="scan-corner scan-corner-bl" /><span className="scan-corner scan-corner-br" />
      </div>
      <p className="scanner-instructions">{cameraError || t.scanning}</p>
      <div className="scanner-actions">
        <button className="button button-outline" type="button" onClick={() => setFacingMode((current) => current === 'environment' ? 'user' : 'environment')}><RefreshCw size={15} />{t.switchCamera}</button>
      </div>
    </div>
  )
}

type CustomerPortalProps = {
  language: AppLanguage
  customer: CustomerView
  businessName: string
  brand: BusinessBrand
  program: LoyaltyProgram
  onRewardRedeem: () => void
  redeemedCount: number
}

export function CustomerPortal({ language, customer, businessName, brand, program, onRewardRedeem, redeemedCount }: CustomerPortalProps) {
  const t = words[language]
  const count = program.type === 'visits' ? customer.visits : customer.points
  const rewards = Math.floor(count / program.target) - redeemedCount
  const visitGoal = program.type === 'visits' ? program.target : 10
  const visitProgress = customer.visits % visitGoal
  const visitPercentage = Math.min((visitProgress / visitGoal) * 100, 100)

  return (
    <div className="customer-portal">
      <header className="portal-header">
        <div className="portal-header-brand">{brand.logo ? <img src={brand.logo} alt="" /> : <Sparkles size={16} />}<strong>{businessName}</strong></div>
        <div className="portal-header-actions"><span className="portal-demo">{t.demoAccount}</span><a className="text-button" href="/acceso-cliente">{t.customerAccess}</a></div>
      </header>
      <main className="portal-content">
        <div className="portal-welcome"><p>{businessName}</p><h1>{t.welcome}, {customer.name.split(' ')[0]} 👋</h1><span>{t.cardSubtitle}</span></div>
        <section className="portal-grid">
          <div className="portal-left">
            <article className="portal-loyalty-card" style={{ '--card-primary': brand.primaryColor, backgroundImage: brand.cover ? `linear-gradient(90deg, ${brand.primaryColor}f2, ${brand.primaryColor}ad), url(${brand.cover})` : undefined } as CSSProperties}>
              <div className="portal-card-brand">
                {brand.logo ? <img src={brand.logo} alt="" /> : <span className="portal-business-mark"><Sparkles size={16} /></span>}
                <span>{businessName}</span><small>{t.loyaltyCard}</small>
              </div>
              <p>{t.welcome}, {customer.name.split(' ')[0]}</p>
              <strong className="portal-reward-name">{program.rewardName}</strong>
              <div className="portal-stickers" aria-label={`${t.stickers}: ${visitProgress}/${visitGoal}`}><span className="portal-stickers-label">{t.stickers}</span><div>{Array.from({ length: Math.min(visitGoal, 10) }, (_, index) => <span className={index < Math.min(visitProgress, 10) ? 'portal-sticker-filled' : ''} key={index}>{index < Math.min(visitProgress, 10) ? <Check size={12} /> : index + 1}</span>)}</div></div>
              <div className="portal-progress-copy"><span>{t.visitsProgress}</span><b>{visitProgress} / {visitGoal} {t.visitPlural}</b></div>
              <div className="portal-progress-bar"><span style={{ width: `${visitPercentage}%` }} /></div>
              <div className="portal-card-bottom"><span>{program.rewardDescription}</span><b>{customer.points} pts</b></div>
            </article>
            <section className="portal-panel">
              <div className="portal-panel-title"><div><h2>{t.customerProfile}</h2><p>{customer.email}</p></div><ShieldCheck size={19} /></div>
              <div className="portal-stat-grid">
                <div><span>{t.pointsBalance}</span><strong>{customer.points}</strong></div>
                <div><span>{t.visitsBalance}</span><strong>{customer.visits}</strong></div>
                <div><span>{t.earnedRewards}</span><strong>{Math.max(rewards, 0)}</strong></div>
              </div>
            </section>
            <section className="portal-panel portal-activity">
              <div className="portal-panel-title"><div><h2>{t.activity}</h2><p>{t.cardSubtitle}</p></div><Clock3 size={18} /></div>
              <div className="portal-activity-item"><span className="activity-dot"><Check size={13} /></span><span><strong>{t.recentVisit}</strong><small>{customer.lastVisit === 'today' ? t.visitPlural : t.visitSingular} · {businessName}</small></span><b>+1 ✓</b></div>
              {customer.lastPointsEarned > 0 && <div className="portal-activity-item"><span className="activity-dot activity-points"><Gift size={13} /></span><span><strong>{t.pointsEarned}</strong><small>{program.rewardName}</small></span><b>+{customer.lastPointsEarned} pts</b></div>}
            </section>
          </div>
          <aside className="portal-right">
            <section className="portal-qr-panel">
              <div className="portal-qr-heading"><span><QrCodeIcon size={18} /></span><div><h2>QR personal</h2><p>{t.qrHint}</p></div></div>
              <div className="portal-qr"><QRCodeSVG value={`clientuyo:customer:${customer.id}`} size={180} level="H" includeMargin /></div>
              <div className="portal-qr-id">ID · {customer.id.toUpperCase()}</div>
            </section>
            <section className="portal-reward-panel">
              <span className="reward-icon-large"><Gift size={20} /></span><h2>{t.availableRewards}</h2>
              {rewards > 0 ? <><p>{program.rewardName}</p><small>{program.rewardDescription}</small><button className="button button-primary" type="button" onClick={onRewardRedeem}>{t.redeem}</button></> : <p className="no-reward">{t.noRewards}</p>}
            </section>
          </aside>
        </section>
        <p className="portal-disclaimer">Demo · {language === 'es' ? 'Tu actividad y QR de esta vista son ficticios.' : 'Aktivität und QR-Code in dieser Ansicht sind Demo-Daten.'}</p>
      </main>
    </div>
  )
}

type BusinessSettingsProps = {
  language: AppLanguage
  businessName: string
  brand: BusinessBrand
  program: LoyaltyProgram
  onSave: (brand: BusinessBrand, program: LoyaltyProgram) => void
}

export function BusinessSettings({ language, businessName, brand, program, onSave }: BusinessSettingsProps) {
  const t = words[language]
  const [draftBrand, setDraftBrand] = useState(brand)
  const [draftProgram, setDraftProgram] = useState(program)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    setDraftBrand(brand)
    setDraftProgram(program)
  }, [brand, program])

  const upload = (key: 'logo' | 'cover') => (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      event.target.value = ''
      setSaved(false)
      window.alert(t.invalidImage)
      return
    }
    const reader = new FileReader()
    reader.onerror = () => window.alert(t.invalidImage)
    reader.onload = () => {
      if (typeof reader.result === 'string') setDraftBrand((current) => ({ ...current, [key]: reader.result as string }))
    }
    reader.readAsDataURL(file)
    event.target.value = ''
  }

  const removeImage = (key: 'logo' | 'cover') => {
    setDraftBrand((current) => ({ ...current, [key]: undefined }))
  }

  const updateProgram = (key: keyof LoyaltyProgram, value: string | number) => {
    setDraftProgram((current) => ({ ...current, [key]: value }))
    setSaved(false)
  }

  return (
    <div className="customize-layout">
      <form className="customize-form" onSubmit={(event) => { event.preventDefault(); onSave(draftBrand, draftProgram); setSaved(true) }}>
        <section className="panel customize-panel">
          <div className="panel-heading"><div><h2><Palette size={16} />{t.brandColors}</h2><p>{t.customizeIntro}</p></div></div>
          <div className="color-fields">
            <label><span>{t.cardColor}</span><input type="color" value={draftBrand.primaryColor} onChange={(event) => { setDraftBrand((current) => ({ ...current, primaryColor: event.target.value })); setSaved(false) }} /></label>
          </div>
          <ImagePicker label={t.logoLabel} help={t.imageHelp} button={t.uploadImage} remove={t.removeImage} image={draftBrand.logo} onUpload={upload('logo')} onRemove={() => removeImage('logo')} />
          <ImagePicker label={t.coverLabel} help={t.imageHelp} button={t.uploadImage} remove={t.removeImage} image={draftBrand.cover} onUpload={upload('cover')} onRemove={() => removeImage('cover')} />
        </section>
        <section className="panel customize-panel">
          <div className="panel-heading"><div><h2><Gift size={16} />{t.programSettings}</h2><p>{t.customizeIntro}</p></div></div>
          <label className="setting-field"><span>{t.programType}</span><select value={draftProgram.type} onChange={(event) => updateProgram('type', event.target.value)}><option value="visits">{t.visitsMode}</option><option value="points">{t.pointsMode}</option></select></label>
          <div className="setting-row">
            <label className="setting-field"><span>{t.target}</span><input type="number" min="1" max="10000" value={draftProgram.target} onChange={(event) => updateProgram('target', Number(event.target.value))} required /></label>
          </div>
          <label className="setting-field"><span>{t.rewardName}</span><input value={draftProgram.rewardName} onChange={(event) => updateProgram('rewardName', event.target.value)} required maxLength={70} /></label>
          <label className="setting-field"><span>{t.rewardDescription}</span><textarea value={draftProgram.rewardDescription} onChange={(event) => updateProgram('rewardDescription', event.target.value)} required maxLength={180} rows={2} /></label>
        </section>
        <div className="settings-actions"><button className="button button-primary" type="submit"><Check size={16} />{t.saveSettings}</button>{saved && <span role="status"><Check size={14} />{t.savedSettings}</span>}</div>
      </form>
      <aside className="panel customize-preview">
        <div className="panel-heading"><div><h2>{t.cardPreview}</h2><p>{businessName}</p></div><RefreshCw size={15} /></div>
        <div className="custom-card-preview" style={{ '--card-primary': draftBrand.primaryColor, backgroundImage: draftBrand.cover ? `linear-gradient(90deg, ${draftBrand.primaryColor}ef, ${draftBrand.primaryColor}a8), url(${draftBrand.cover})` : undefined } as CSSProperties}>
          <div className="custom-card-brand">{draftBrand.logo ? <img src={draftBrand.logo} alt="" /> : <span><Sparkles size={15} /></span>}<strong>{businessName}</strong></div>
          <small>{t.cardTitle}</small><h3>{draftProgram.rewardName}</h3>
          <div className="custom-card-stamps">{Array.from({ length: 5 }, (_, index) => <span className={index < 3 ? 'is-filled' : ''} key={index}>{index < 3 ? <Check size={13} /> : index + 1}</span>)}</div>
          <p>{draftProgram.rewardDescription}</p>
        </div>
        <p className="preview-help">{language === 'es' ? 'Los cambios se aplican a este negocio en la demostración. Cada negocio tendrá su propia configuración al conectar Supabase.' : 'Die Änderungen gelten in der Demo für dieses Geschäft. Mit Supabase erhält jedes Geschäft eigene Einstellungen.'}</p>
      </aside>
    </div>
  )
}

function ImagePicker({ label, help, button, remove, image, onUpload, onRemove }: { label: string; help: string; button: string; remove: string; image?: string; onUpload: (event: ChangeEvent<HTMLInputElement>) => void; onRemove: () => void }) {
  return (
    <div className="image-picker">
      <div className="image-picker-preview">{image ? <img src={image} alt="" /> : <Upload size={18} />}</div>
      <div className="image-picker-copy"><strong>{label}</strong><small>{help}</small><div className="image-picker-actions"><label className="button button-outline"><ImagePlus size={14} />{button}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={onUpload} /></label>{image && <button className="text-button" type="button" onClick={onRemove}><X size={14} />{remove}</button>}</div></div>
    </div>
  )
}
