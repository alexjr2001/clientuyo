import { useEffect, useState } from 'react'
import type { ChangeEvent, CSSProperties, FormEvent } from 'react'
import { Building2, Check, ImagePlus, Plus, Shield, Store, Upload, UserPlus, Users, X } from 'lucide-react'
import { DEMO_BUSINESS } from './business-config'
import type { BusinessUser, BusinessWorkspace } from './business-config'

type PlatformProps = {
  businesses: BusinessWorkspace[]
  selectedBusinessId: string
  onSelectBusiness: (id: string) => void
  onCreateBusiness: (business: BusinessWorkspace) => void
  onUpdateBusiness: (business: BusinessWorkspace) => void
  onAddUser: (businessId: string, user: BusinessUser) => void
}

const readImage = (event: ChangeEvent<HTMLInputElement>, onRead: (image: string) => void) => {
  const file = event.target.files?.[0]
  if (!file) return
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
    event.target.value = ''
    window.alert('Elige una imagen PNG, JPG o WebP de hasta 2 MB.')
    return
  }
  const reader = new FileReader()
  reader.onerror = () => window.alert('No se pudo leer la imagen. Inténtalo de nuevo.')
  reader.onload = () => {
    if (typeof reader.result === 'string') onRead(reader.result)
  }
  reader.readAsDataURL(file)
  event.target.value = ''
}

export default function Platform({ businesses, selectedBusinessId, onSelectBusiness, onCreateBusiness, onUpdateBusiness, onAddUser }: PlatformProps) {
  const selected = businesses.find((business) => business.id === selectedBusinessId) ?? businesses[0]
  const [newName, setNewName] = useState('')
  const [newBranch, setNewBranch] = useState('')
  const [newLanguage, setNewLanguage] = useState<'es' | 'de'>('es')
  const [newColor, setNewColor] = useState(DEMO_BUSINESS.brand.primaryColor)
  const [draft, setDraft] = useState<BusinessWorkspace | null>(selected ?? null)
  const [userName, setUserName] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [userRole, setUserRole] = useState<BusinessUser['role']>('employee')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    setDraft(selected ?? null)
  }, [selected])

  const createBusiness = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = newName.trim()
    if (!name) return
    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`
    const business: BusinessWorkspace = {
      id: slug,
      name,
      branch: newBranch.trim() || (newLanguage === 'es' ? 'Sucursal principal' : 'Hauptfiliale'),
      language: newLanguage,
      brand: { ...DEMO_BUSINESS.brand, primaryColor: newColor },
      program: {
        type: 'visits',
        target: 10,
        rewardName: newLanguage === 'es' ? 'Recompensa' : 'Prämie',
        rewardDescription: newLanguage === 'es' ? 'Una recompensa para tus clientes.' : 'Eine Prämie für deine Kunden.',
      },
      users: [],
    }
    onCreateBusiness(business)
    setNewName('')
    setNewBranch('')
    setNotice(`Se creó ${business.name}.`)
  }

  const saveBranding = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft) return
    onUpdateBusiness(draft)
    setNotice(`Se guardó la personalización de ${draft.name}.`)
  }

  const addUser = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selected || !userName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail.trim())) return
    onAddUser(selected.id, {
      id: `user-${Date.now()}`,
      name: userName.trim(),
      email: userEmail.trim(),
      role: userRole,
    })
    setUserName('')
    setUserEmail('')
    setNotice('Usuario agregado al negocio. La autenticación se conectará con Supabase.')
  }

  const updateDraft = (changes: Partial<BusinessWorkspace>) => setDraft((current) => current ? { ...current, ...changes } : current)
  const updateBrand = (changes: Partial<BusinessWorkspace['brand']>) => setDraft((current) => current ? { ...current, brand: { ...current.brand, ...changes } } : current)

  return (
    <div className="platform-shell">
      <header className="platform-topbar">
        <a className="platform-logo" href="/plataforma"><span><Shield size={19} /></span><strong>Clientuyo</strong></a>
        <div><small>ADMINISTRACIÓN GLOBAL</small><h1>Plataforma</h1></div>
        <span className="platform-badge">Demo administrativa</span>
      </header>
      <main className="platform-content">
        <section className="platform-intro">
          <div><p className="platform-eyebrow">CONTROL DE CLIENTUYO</p><h2>Administra tus negocios</h2><p>Crea espacios independientes, define su identidad y prepara los usuarios de cada equipo.</p></div>
          <div className="platform-count"><Building2 size={19} /><strong>{businesses.length}</strong><span>negocios</span></div>
        </section>

        {notice && <p className="platform-notice" role="status"><Check size={15} />{notice}<button type="button" aria-label="Cerrar" onClick={() => setNotice('')}><X size={14} /></button></p>}

        <div className="platform-layout">
          <div className="platform-main-column">
            <section className="platform-panel">
              <div className="platform-section-heading"><span><Plus size={17} /></span><div><h2>Crear un negocio</h2><p>Prepara el nombre, idioma y color de la tarjeta.</p></div></div>
              <form className="platform-form" onSubmit={createBusiness}>
                <label><span>Nombre del negocio</span><input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Ej. Panadería La Esquina" required maxLength={100} /></label>
                <label><span>Sucursal principal</span><input value={newBranch} onChange={(event) => setNewBranch(event.target.value)} placeholder="Ej. Centro" maxLength={100} /></label>
                <label><span>Idioma del negocio</span><select value={newLanguage} onChange={(event) => setNewLanguage(event.target.value as 'es' | 'de')}><option value="es">Español</option><option value="de">Deutsch</option></select></label>
                <label className="platform-color-field"><span>Color de la tarjeta</span><input type="color" value={newColor} onChange={(event) => setNewColor(event.target.value)} /></label>
                <button className="button button-primary" type="submit"><Plus size={15} />Crear negocio</button>
              </form>
            </section>

            <section className="platform-panel">
              <div className="platform-section-heading"><span><Store size={17} /></span><div><h2>Negocios</h2><p>Selecciona el espacio que quieres configurar o abrir.</p></div></div>
              <div className="platform-business-list">
                {businesses.map((business) => (
                  <article className={`platform-business-row ${selected?.id === business.id ? 'platform-business-selected' : ''}`} key={business.id}>
                    <span className="platform-business-avatar">{business.brand.logo ? <img src={business.brand.logo} alt="" /> : <Store size={18} />}</span>
                    <span className="platform-business-meta"><strong>{business.name}</strong><small>{business.branch} · {business.language.toUpperCase()}</small></span>
                    <button className="button button-outline" type="button" onClick={() => onSelectBusiness(business.id)}>Configurar</button>
                    <button className="button button-primary" type="button" onClick={() => { onSelectBusiness(business.id); window.location.assign('/') }}>Abrir panel</button>
                  </article>
                ))}
              </div>
            </section>

            {selected && draft && (
              <section className="platform-panel">
                <div className="platform-section-heading"><span><ImagePlus size={17} /></span><div><h2>Identidad de {selected.name}</h2><p>Personaliza las imágenes y el color de la tarjeta de fidelización.</p></div></div>
                <form className="platform-brand-form" onSubmit={saveBranding}>
                  <div className="platform-brand-fields">
                    <label><span>Nombre del negocio</span><input value={draft.name} onChange={(event) => updateDraft({ name: event.target.value })} required maxLength={100} /></label>
                    <label><span>Sucursal principal</span><input value={draft.branch} onChange={(event) => updateDraft({ branch: event.target.value })} maxLength={100} /></label>
                    <label><span>Idioma</span><select value={draft.language} onChange={(event) => updateDraft({ language: event.target.value as 'es' | 'de' })}><option value="es">Español</option><option value="de">Deutsch</option></select></label>
                    <label className="platform-color-field"><span>Color de la tarjeta</span><input type="color" value={draft.brand.primaryColor} onChange={(event) => updateBrand({ primaryColor: event.target.value })} /></label>
                  </div>
                  <div className="platform-image-grid">
                    <PlatformImage label="Foto o logo del negocio (resumen y tarjeta)" image={draft.brand.logo} onChange={(logo) => updateBrand({ logo })} />
                    <PlatformImage label="Imagen de tarjeta de visitas" image={draft.brand.cover} onChange={(cover) => updateBrand({ cover })} />
                  </div>
                  <div className="platform-preview" style={{ '--preview-brand': draft.brand.primaryColor, backgroundImage: draft.brand.cover ? `linear-gradient(90deg, ${draft.brand.primaryColor}e8, ${draft.brand.primaryColor}96), url(${draft.brand.cover})` : undefined } as CSSProperties}>
                    <span>{draft.brand.logo ? <img src={draft.brand.logo} alt="" /> : <Store size={17} />}{draft.name || 'Nombre del negocio'}</span><strong>Tu próxima recompensa</strong><small>Tarjeta de visitas · {draft.program.target} visitas</small>
                  </div>
                  <button className="button button-primary" type="submit"><Check size={15} />Guardar identidad</button>
                </form>
              </section>
            )}
          </div>

          {selected && (
            <aside className="platform-panel platform-users-panel">
              <div className="platform-section-heading"><span><Users size={17} /></span><div><h2>Usuarios del negocio</h2><p>{selected.name}</p></div></div>
              <div className="platform-user-list">
                {selected.users.map((user) => <div className="platform-user-row" key={user.id}><span className="platform-user-avatar">{user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span><span><strong>{user.name}</strong><small>{user.email}</small></span><em>{user.role === 'admin' ? 'Admin' : 'Personal'}</em></div>)}
                {selected.users.length === 0 && <p className="platform-empty-users">Aún no hay usuarios. Crea la primera cuenta de acceso del equipo.</p>}
              </div>
              <form className="platform-user-form" onSubmit={addUser}>
                <h3><UserPlus size={16} />Agregar usuario</h3>
                <label><span>Nombre</span><input value={userName} onChange={(event) => setUserName(event.target.value)} required maxLength={100} /></label>
                <label><span>Correo de acceso</span><input type="email" value={userEmail} onChange={(event) => setUserEmail(event.target.value)} required maxLength={254} /></label>
                <label><span>Permiso</span><select value={userRole} onChange={(event) => setUserRole(event.target.value as BusinessUser['role'])}><option value="employee">Personal</option><option value="admin">Administrador</option></select></label>
                <button className="button button-primary" type="submit"><UserPlus size={15} />Agregar a {selected.name}</button>
                <p className="platform-auth-note">La cuenta queda registrada en esta demo. Inicio de sesión, invitaciones y permisos reales requieren Supabase Auth y RLS.</p>
              </form>
            </aside>
          )}
        </div>
        <p className="platform-footer">Los negocios y usuarios se guardan en este navegador para la demostración. No se crean cuentas de autenticación todavía.</p>
      </main>
    </div>
  )
}

function PlatformImage({ label, image, onChange }: { label: string; image?: string; onChange: (image: string | undefined) => void }) {
  return (
    <div className="platform-image-control">
      <div className="platform-image-preview">{image ? <img src={image} alt="" /> : <Upload size={19} />}</div>
      <div><strong>{label}</strong><small>PNG, JPG o WebP · máximo 2 MB</small>
        <label className="button button-outline"><ImagePlus size={14} />Subir imagen<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => readImage(event, onChange)} /></label>
        {image && <button className="platform-remove-image" type="button" onClick={() => onChange(undefined)}>Quitar imagen</button>}
      </div>
    </div>
  )
}
