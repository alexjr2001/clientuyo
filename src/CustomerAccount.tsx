import { useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { getSupabaseClient } from './supabase'
import { operationError } from './real-data'
import WorkspaceSwitch from './WorkspaceSwitch'
import { CreditCard, Camera, QrCode, Sparkles, Store, Ticket, UserRound, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { businessImageUrl } from './business-images'
import { customerQrValue } from './customer-qr'
import { profileImageUrl, removeProfileImage, uploadProfileImage, validProfileImage } from './customer-profile-image'
import ProfileAvatar from './ProfileAvatar'

type Card = { business_id: string; customer_id: string; business_name: string; points: number; visits_total: number; logo_path: string | null }
type Coupon = { coupon_id: string; customer_id: string; business_name: string; reward_description: string; expires_at: string }
type Profile = { name: string | null; phone: string | null; birth_date: string | null; photo_path: string | null; ambiguous_businesses: number }
type Business = { id: string; name: string; language: 'es' | 'de' }

function isCard(value: unknown): value is Card {
  return typeof value === 'object' && value !== null
    && 'business_id' in value && typeof value.business_id === 'string'
    && 'customer_id' in value && typeof value.customer_id === 'string'
    && 'business_name' in value && typeof value.business_name === 'string'
    && 'points' in value && typeof value.points === 'number'
    && 'visits_total' in value && typeof value.visits_total === 'number'
    && 'logo_path' in value && (typeof value.logo_path === 'string' || value.logo_path === null)
}

function isCoupon(value: unknown): value is Coupon {
  return typeof value === 'object' && value !== null
    && 'coupon_id' in value && typeof value.coupon_id === 'string'
    && 'customer_id' in value && typeof value.customer_id === 'string'
    && 'business_name' in value && typeof value.business_name === 'string'
    && 'reward_description' in value && typeof value.reward_description === 'string'
    && 'expires_at' in value && typeof value.expires_at === 'string'
}

function accountSection() {
  if (window.location.hash === '#perfil') return 'profile'
  if (window.location.hash === '#cupones') return 'coupons'
  return 'cards'
}

export default function CustomerAccount({ businessId, signOut }: { businessId?: string; signOut: () => void }) {
  const [cards, setCards] = useState<Card[] | null>(null)
  const [coupons, setCoupons] = useState<Coupon[] | null>(null)
  const [couponError, setCouponError] = useState('')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [business, setBusiness] = useState<Business | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [photoPath, setPhotoPath] = useState<string | null>(null)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [consent, setConsent] = useState(false)
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [passwordCode, setPasswordCode] = useState('')
  const [passwordCodeSent, setPasswordCodeSent] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [selectedLanguage, setSelectedLanguage] = useState<'es' | 'de'>('es')
  const [section, setSection] = useState<'cards' | 'profile' | 'coupons'>(accountSection)
  const [qrCard, setQrCard] = useState<Card | null>(null)
  const language = business?.language ?? selectedLanguage
  const de = language === 'de'

  useEffect(() => {
    let active = true
    void (async () => {
      const client = getSupabaseClient()
      const [cardsResult, profileResult, businessResult] = await Promise.all([
        client.rpc('get_my_customer_cards'),
        client.rpc('get_customer_account').single().overrideTypes<Profile, { merge: false }>(),
        businessId ? client.rpc('get_registration_business', { p_business_id: businessId }).maybeSingle().overrideTypes<Business, { merge: false }>() : Promise.resolve(null),
      ])
      if (cardsResult.error) throw cardsResult.error
      if (profileResult.error) throw profileResult.error
      if (businessResult?.error) throw businessResult.error
      if (!Array.isArray(cardsResult.data) || !cardsResult.data.every(isCard) || !profileResult.data) throw new Error('Invalid account response.')
      if (businessId && !businessResult?.data) throw new Error('Business not found.')
      if (active) {
        setCards(cardsResult.data)
        setProfile(profileResult.data)
        setName(profileResult.data.name ?? '')
        setPhone(profileResult.data.phone ?? '')
        setBirthDate(profileResult.data.birth_date ?? '')
        setPhotoPath(profileResult.data.photo_path)
        setBusiness(businessResult?.data ?? null)
      }
    })().catch((loadError: unknown) => { if (active) setError(operationError(loadError)) })
    return () => { active = false }
  }, [businessId])

  useEffect(() => {
    const changed = () => setSection(accountSection())
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])

  useEffect(() => {
    if (businessId || section !== 'coupons') return
    let active = true
    setCoupons(null)
    setCouponError('')
    void (async () => {
      try {
        const { data, error: loadError } = await getSupabaseClient().rpc('get_my_campaign_coupons')
        if (loadError) throw loadError
        if (!Array.isArray(data) || !data.every(isCoupon)) throw new Error('Invalid coupons response.')
        if (active) setCoupons(data)
      } catch (loadError) {
        if (active) setCouponError(operationError(loadError, language))
      }
    })()
    return () => { active = false }
  }, [businessId, section, language])

  const register = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!businessId) return
    setBusy(true); setError('')
    try {
      const client = getSupabaseClient()
      const saved = await client.rpc('save_customer_profile', { p_name: name.trim(), p_phone: phone.trim() || null, p_birth_date: birthDate || null })
      if (saved.error) throw saved.error
      const result = await client.rpc('register_customer_for_business', { p_business_id: businessId, p_marketing_consent: consent })
      if (result.error) {
        if (result.error.code === 'P0001') {
          setError(de ? 'Doppelte Kundendaten müssen vom Geschäft geprüft werden.' : 'Hay registros duplicados. Pide al negocio que los revise.')
          return
        }
        throw result.error
      }
      if (typeof result.data !== 'string') throw new Error('Invalid registration result.')
      window.location.assign(`/mis-tarjetas/${result.data}`)
    } catch (saveError) {
      setError(operationError(saveError, language))
    } finally { setBusy(false) }
  }

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    let uploadedPath: string | null = null
    try {
      if (photoFile) {
        const { data: { user } } = await getSupabaseClient().auth.getUser()
        if (!user) throw new Error('Authenticated customer not found.')
        uploadedPath = await uploadProfileImage(user.id, photoFile)
      }
      const result = await getSupabaseClient().rpc('save_customer_profile', { p_name: name.trim(), p_phone: phone.trim() || null, p_birth_date: birthDate || null, p_photo_path: uploadedPath ?? photoPath })
      if (result.error) throw result.error
      if (uploadedPath && photoPath) await removeProfileImage(photoPath).catch((cleanupError: unknown) => {
        console.error('Clientuyo: no se pudo retirar la foto anterior.', cleanupError instanceof Error ? cleanupError.name : 'Unknown error')
      })
      if (uploadedPath) setPhotoPath(uploadedPath)
      setPhotoFile(null)
      window.dispatchEvent(new Event('clientuyo:profile-updated'))
      setNotice(de ? 'Profil gespeichert.' : 'Perfil guardado.')
    } catch (saveError) {
      if (uploadedPath) await removeProfileImage(uploadedPath).catch((cleanupError: unknown) => {
        console.error('Clientuyo: no se pudo retirar la foto no guardada.', cleanupError instanceof Error ? cleanupError.name : 'Unknown error')
      })
      setError(operationError(saveError, language))
    } finally { setBusy(false) }
  }

  const chooseProfilePhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!validProfileImage(file)) {
      setError(de ? 'Wähle ein PNG-, JPG- oder WebP-Bild bis 2 MB.' : 'Elige una imagen PNG, JPG o WebP de hasta 2 MB.')
      return
    }
    setError('')
    setPhotoFile(file)
  }

  const profilePreview = useMemo(() => photoFile ? URL.createObjectURL(photoFile) : profileImageUrl(photoPath), [photoFile, photoPath])
  useEffect(() => () => {
    if (photoFile && profilePreview) URL.revokeObjectURL(profilePreview)
  }, [photoFile, profilePreview])

  const setAccountPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      if (password !== passwordConfirmation) {
        setError(de ? 'Die Passwörter stimmen nicht überein.' : 'Las contraseñas no coinciden.')
        return
      }
      const client = getSupabaseClient()
      if (!passwordCodeSent) {
        const { error: reauthError } = await client.auth.reauthenticate()
        if (reauthError) throw reauthError
        setPasswordCodeSent(true)
        setNotice(de ? 'Wir haben einen Bestätigungscode an deine E-Mail gesendet.' : 'Te enviamos un código de confirmación al correo.')
        return
      }
      const { error: updateError } = await client.auth.updateUser({ password, nonce: passwordCode.trim() })
      if (updateError) throw updateError
      setPassword('')
      setPasswordConfirmation('')
      setPasswordCode('')
      setPasswordCodeSent(false)
      setNotice(de ? 'Passwort gespeichert.' : 'Contraseña guardada.')
    } catch (updateError) {
      const code = updateError && typeof updateError === 'object' && 'code' in updateError ? updateError.code : ''
      if (code === 'reauthentication_needed' || code === 'reauthentication_not_valid') {
        setError(de ? 'Der Bestätigungscode ist ungültig oder abgelaufen. Fordere einen neuen Code an.' : 'El código de confirmación no es válido o expiró. Solicita uno nuevo.')
        setPasswordCodeSent(false)
        setPasswordCode('')
      } else {
        setError(operationError(updateError, language))
      }
    } finally { setBusy(false) }
  }

  return <div className="customer-portal">
    <header className="portal-header"><a className="portal-header-brand" href="/"><img src="/favicon.svg" alt="" /><strong>Clientuyo</strong></a><div>{!businessId && <WorkspaceSwitch language={language} inCustomerArea />}{!businessId && <label className="real-language"><span className="sr-only">Idioma / Sprache</span><select value={selectedLanguage} onChange={(event) => setSelectedLanguage(event.target.value === 'de' ? 'de' : 'es')}><option value="es">Español</option><option value="de">Deutsch</option></select></label>}<ProfileAvatar /><button className="text-button" type="button" onClick={signOut}>{de ? 'Abmelden' : 'Cerrar sesión'}</button></div></header>
    {!businessId && <aside className="customer-side-nav" aria-label={de ? 'Kundenbereich' : 'Espacio de cliente'}>
      <a className="customer-side-brand" href="/mis-tarjetas"><Sparkles size={18} /><strong>Clientuyo</strong></a>
      <nav>
        <a className={section === 'cards' ? 'customer-side-nav-active' : ''} href="/mis-tarjetas"><CreditCard size={18} />{de ? 'Meine Karten' : 'Mis tarjetas'}</a>
        <a className={section === 'coupons' ? 'customer-side-nav-active' : ''} href="/mis-tarjetas#cupones"><Ticket size={18} />{de ? 'Meine Gutscheine' : 'Mis cupones'}</a>
        <a className={section === 'profile' ? 'customer-side-nav-active' : ''} href="/mis-tarjetas#perfil"><UserRound size={18} />{de ? 'Mein Profil' : 'Mi perfil'}</a>
      </nav>
    </aside>}
    <main className={`customer-access ${!businessId ? 'customer-access-with-nav' : ''}`}><section className="portal-panel customer-access-panel">
      <h1>{businessId ? (business ? `${de ? 'Anmeldung bei' : 'Registro en'} ${business.name}` : de ? 'Geschäft wird geladen…' : 'Cargando negocio…') : section === 'cards' ? (de ? 'Meine Karten' : 'Mis tarjetas') : section === 'coupons' ? (de ? 'Meine Gutscheine' : 'Mis cupones') : (de ? 'Mein Profil' : 'Mi perfil')}</h1>
      {error && <p className="real-error" role="alert">{error}</p>}
      {!cards && !error && <p className="real-loading" role="status">{de ? 'Wird geladen…' : 'Cargando…'}</p>}
      {profile && Number(profile.ambiguous_businesses) > 0 && <p className="real-error" role="alert">{de ? 'Ein Geschäft hat doppelte Einträge für deine E-Mail. Bitte das Geschäft um Prüfung.' : 'Hay registros duplicados con tu correo en un negocio. Pide al negocio que los revise.'}</p>}
      {businessId && business && profile && <form className="customer-access-content" onSubmit={(event) => void register(event)}>
        <p>{de ? 'Prüfe deine Daten und bestätige die Anmeldung bei diesem Geschäft.' : 'Revisa tus datos y confirma tu registro en este negocio.'}</p>
        <label className="setting-field"><span>{de ? 'Vor- und Nachname' : 'Nombre y apellidos'}</span><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} /></label>
        <label className="setting-field"><span>{de ? 'Telefon' : 'Teléfono'}</span><input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={40} /></label>
        <label className="setting-field"><span>{de ? 'Geburtsdatum' : 'Fecha de nacimiento'}</span><input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} /></label>
        <label className="real-consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>{de ? 'Ich stimme Werbung von diesem Geschäft zu.' : 'Acepto recibir comunicaciones comerciales de este negocio.'}</span></label>
        <button className="button button-primary" type="submit" disabled={busy}>{de ? 'Registrierung bestätigen' : 'Confirmar registro'}</button>
      </form>}
      {!businessId && cards && section === 'cards' && <div className="customer-access-content">
        <div className="customer-card-list">
          {cards.length ? cards.map((card) => {
            const logo = businessImageUrl(card.logo_path)
            return <article className="customer-card-list-item" key={card.customer_id}>
              <a className="customer-card-list-main" href={`/mis-tarjetas/${card.customer_id}`}>
                <span className="customer-card-list-logo">{logo ? <img src={logo} alt="" /> : <Store size={22} />}</span>
                <span className="customer-card-list-copy"><strong>{card.business_name}</strong><small>{card.visits_total} {de ? 'Besuche' : 'visitas'} · {card.points} {de ? 'Punkte' : 'puntos'}</small></span>
                <b aria-hidden="true">→</b>
              </a>
              <button className="customer-card-qr-button" type="button" aria-label={`${de ? 'QR anzeigen für' : 'Mostrar QR de'} ${card.business_name}`} onClick={() => setQrCard(card)}><QrCode size={20} /></button>
            </article>
          }) : <p>{de ? 'Du hast noch keine Karten. Scanne den Registrierungs-QR eines Geschäfts.' : 'Aún no tienes tarjetas. Escanea el QR de registro de un negocio.'}</p>}
        </div>
      </div>}
      {!businessId && section === 'coupons' && <div className="customer-access-content">
        <p>{de ? 'Zeige deinen QR-Code im Geschäft, um einen Gutschein einzulösen.' : 'Muestra tu código QR en el negocio para canjear un cupón.'}</p>
        {couponError && <p className="real-error" role="alert">{couponError}</p>}
        {!coupons && !couponError && <p className="real-loading" role="status">{de ? 'Gutscheine werden geladen…' : 'Cargando cupones…'}</p>}
        {coupons && (coupons.length ? <div className="customer-card-list">
          {coupons.map((coupon) => <article className="customer-card-list-item" key={coupon.coupon_id}>
            <a className="customer-card-list-main" href={`/mis-tarjetas/${coupon.customer_id}`}>
              <span className="customer-card-list-logo"><Ticket size={22} /></span>
              <span className="customer-card-list-copy"><strong>{coupon.reward_description}</strong><small>{coupon.business_name} · {de ? 'Gültig bis' : 'Válido hasta'} {coupon.expires_at.split('-').reverse().join('/')}</small></span>
              <b aria-hidden="true">→</b>
            </a>
          </article>)}
        </div> : <p>{de ? 'Du hast derzeit keine gültigen Gutscheine.' : 'Por ahora no tienes cupones disponibles.'}</p>)}
      </div>}
      {!businessId && profile && section === 'profile' && <div className="customer-access-content">
        <form className="customer-access-content" onSubmit={(event) => void saveProfile(event)}>
          <div className="customer-profile-photo">
            <span>{profilePreview ? <img src={profilePreview} alt="" /> : <UserRound size={28} />}</span>
            <label className="button button-outline"><Camera size={15} />{de ? 'Foto ändern' : 'Cambiar foto'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseProfilePhoto} /></label>
            <small>{de ? 'PNG, JPG oder WebP · maximal 2 MB' : 'PNG, JPG o WebP · máximo 2 MB'}</small>
          </div>
          <label className="setting-field"><span>{de ? 'Vor- und Nachname' : 'Nombre y apellidos'}</span><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} /></label>
          <label className="setting-field"><span>{de ? 'Telefon' : 'Teléfono'}</span><input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={40} /></label>
          <label className="setting-field"><span>{de ? 'Geburtsdatum' : 'Fecha de nacimiento'}</span><input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} /></label>
          <button className="button button-primary" disabled={busy} type="submit">{de ? 'Profil speichern' : 'Guardar perfil'}</button>
        </form>
        <form className="customer-access-content" onSubmit={(event) => void setAccountPassword(event)}>
          <label className="setting-field"><span>{de ? 'Neues Passwort' : 'Nueva contraseña'}</span><input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required /></label>
          <label className="setting-field"><span>{de ? 'Passwort bestätigen' : 'Confirmar contraseña'}</span><input type="password" autoComplete="new-password" value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} minLength={8} required /></label>
          {passwordCodeSent && <label className="setting-field"><span>{de ? 'E-Mail-Bestätigungscode' : 'Código de confirmación por correo'}</span><input inputMode="numeric" autoComplete="one-time-code" value={passwordCode} onChange={(event) => setPasswordCode(event.target.value)} required /></label>}
          <p className="real-muted">{de ? 'Zum Schutz deines Kontos wird zuerst ein Code an deine E-Mail gesendet.' : 'Para proteger tu cuenta, primero enviaremos un código a tu correo.'}</p>
          <button className="button button-outline" disabled={busy} type="submit">{passwordCodeSent ? (de ? 'Code prüfen und Passwort speichern' : 'Verificar código y guardar') : (de ? 'Bestätigungscode senden' : 'Enviar código de confirmación')}</button>
        </form>
        {notice && <p className="platform-notice" role="status">{notice}</p>}
      </div>}
    </section></main>
    {qrCard && <div className="modal-backdrop" role="presentation" onClick={() => setQrCard(null)}>
      <section className="visit-modal customer-card-qr-modal" role="dialog" aria-modal="true" aria-labelledby="customer-card-qr-title" onClick={(event) => event.stopPropagation()}>
        <div className="modal-heading"><div><span className="modal-icon"><QrCode size={18} /></span><h2 id="customer-card-qr-title">{qrCard.business_name}</h2></div><button className="icon-button" type="button" aria-label={de ? 'Schließen' : 'Cerrar'} onClick={() => setQrCard(null)}><X size={19} /></button></div>
        <p className="modal-intro">{de ? 'Zeige diesen QR-Code dem Personal, um deinen Besuch zu registrieren.' : 'Muestra este QR al personal para registrar tu visita y obtener puntos.'}</p>
        <div className="portal-qr"><QRCodeSVG value={customerQrValue(qrCard.business_id, qrCard.customer_id)} size={220} level="H" includeMargin /></div>
      </section>
    </div>}
  </div>
}
