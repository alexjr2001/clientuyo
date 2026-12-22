import { useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, Check, Plus, Store, Users } from 'lucide-react'
import BusinessEditor from './BusinessEditor'
import PlatformVisitRewardEditor from './PlatformVisitRewardEditor'
import { getSupabaseClient } from './supabase'
import { operationError } from './real-data'
import { businessImageUrl } from './business-images'
import type { BusinessLanguage, MemberRole, WorkspaceData } from './real-data'

type Props = { data: WorkspaceData; refresh: () => Promise<void> }

export default function RealPlatform({ data, refresh }: Props) {
  const [selectedId, setSelectedId] = useState('')
  const selected = data.businesses.find((business) => business.id === selectedId) ?? data.businesses[0]
  const [name, setName] = useState('')
  const [branchName, setBranchName] = useState('')
  const [language, setLanguage] = useState<BusinessLanguage>('es')
  const [cardColor, setCardColor] = useState('#28362d')
  const [userId, setUserId] = useState('')
  const [role, setRole] = useState<MemberRole>('employee')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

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
        setError('Se guardó el cambio, pero no se pudo actualizar la pantalla. Recarga para comprobarlo.')
      } else {
        setError(operationError(actionError))
      }
    } finally {
      setBusy(false)
    }
  }

  const createBusiness = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void run(async () => {
      const { data: id, error: createError } = await getSupabaseClient().rpc('create_business_with_branch', {
        p_name: name.trim(),
        p_language: language,
        p_card_color: cardColor,
        p_branch_name: branchName.trim(),
      })
      if (createError) throw createError
      if (typeof id !== 'string') throw new Error('Supabase no devolvió el identificador del negocio.')
      setSelectedId(id)
      setName('')
      setBranchName('')
    }, 'Negocio creado.')
  }

  const addMember = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selected) return
    void run(async () => {
      const { error: insertError } = await getSupabaseClient().from('business_memberships').insert({ business_id: selected.id, user_id: userId.trim(), role }).select('user_id').single()
      if (insertError) throw insertError
      setUserId('')
    }, 'Acceso asignado.')
  }

  const removeMember = (memberId: string) => {
    if (!selected || !window.confirm('¿Quitar el acceso de este usuario a este negocio?')) return
    void run(async () => {
      const { error: deleteError } = await getSupabaseClient().from('business_memberships').delete().eq('business_id', selected.id).eq('user_id', memberId).select('user_id').single()
      if (deleteError) throw deleteError
    }, 'Acceso eliminado.')
  }

  return (
    <main className="platform-content">
      <section className="platform-intro">
        <div><p className="platform-eyebrow">CONTROL DE CLIENTUYO</p><h2>Administra tus negocios</h2><p>Los cambios se guardan en Supabase.</p></div>
        <div className="platform-count"><Building2 size={19} /><strong>{data.businesses.length}</strong><span>negocios</span></div>
      </section>
      {notice && <p className="platform-notice" role="status"><Check size={15} />{notice}</p>}
      {error && <p className="real-error" role="alert">{error}</p>}
      <div className="platform-layout">
        <div className="platform-main-column">
          <section className="platform-panel">
            <div className="platform-section-heading"><span><Plus size={17} /></span><div><h2>Crear un negocio</h2><p>Se creará también su primera sucursal.</p></div></div>
            <form className="platform-form" onSubmit={createBusiness}>
              <label><span>Nombre del negocio</span><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} /></label>
              <label><span>Sucursal principal</span><input value={branchName} onChange={(event) => setBranchName(event.target.value)} required maxLength={100} /></label>
              <label><span>Idioma del negocio</span><select value={language} onChange={(event) => setLanguage(event.target.value === 'de' ? 'de' : 'es')}><option value="es">Español</option><option value="de">Deutsch</option></select></label>
              <label className="platform-color-field"><span>Color de la tarjeta</span><input type="color" value={cardColor} onChange={(event) => setCardColor(event.target.value)} /></label>
              <button className="button button-primary" type="submit" disabled={busy}><Plus size={15} />Crear negocio</button>
            </form>
          </section>
          <section className="platform-panel">
            <div className="platform-section-heading"><span><Store size={17} /></span><div><h2>Negocios</h2><p>Selecciona un negocio para administrarlo.</p></div></div>
            {data.businesses.length === 0 ? <p className="real-muted">Aún no has creado negocios.</p> : <div className="platform-business-list">
              {data.businesses.map((business) => <article className={`platform-business-row ${selected?.id === business.id ? 'platform-business-selected' : ''}`} key={business.id}>
                <span className="platform-business-avatar">{business.logo_path ? <img src={businessImageUrl(business.logo_path)} alt="" /> : <Store size={18} />}</span>
                <span className="platform-business-meta"><strong>{business.name}</strong><small>{business.language.toUpperCase()}</small></span>
                <button className={`button ${selected?.id === business.id ? 'platform-selected-button' : 'button-outline'}`} type="button" aria-pressed={selected?.id === business.id} disabled={selected?.id === business.id} onClick={() => setSelectedId(business.id)}>
                  {selected?.id === business.id && <Check size={14} />}{selected?.id === business.id ? 'Seleccionado' : 'Configurar'}
                </button>
                <a className="button button-primary" href={`/negocio/${business.id}`}>Abrir panel</a>
              </article>)}
            </div>}
          </section>
          {selected && <>
            <section className="platform-selected-context" aria-label="Negocio que estás configurando">
              <span className="platform-selected-context-icon"><Store size={20} /></span>
              <div><small>CONFIGURANDO ESTE NEGOCIO</small><h2>{selected.name}</h2><p>{data.branches.filter((branch) => branch.business_id === selected.id).length} sucursales · {selected.language === 'de' ? 'Alemán' : 'Español'}</p></div>
              <span className="platform-selected-context-badge"><Check size={14} />Seleccionado</span>
            </section>
            <div className="platform-config-sections">
              <BusinessEditor business={selected} branches={data.branches.filter((branch) => branch.business_id === selected.id)} canEdit operator language="es" refresh={refresh} />
              <PlatformVisitRewardEditor key={selected.id} business={selected} refresh={refresh} />
            </div>
          </>}
        </div>
        {selected && <aside className="platform-panel platform-users-panel">
          <div className="platform-section-heading"><span><Users size={17} /></span><div><h2>Acceso al negocio</h2><p>{selected.name}</p></div></div>
          <p className="real-muted">Asigna un usuario que ya exista en Authentication → Users de Supabase mediante su User UID. La creación de cuentas desde Clientuyo aún no está disponible.</p>
          <div className="platform-user-list">
            {data.memberships.filter((member) => member.business_id === selected.id).map((member) => <div className="real-member" key={member.user_id}><span><strong>{member.role === 'admin' ? 'Administrador' : 'Personal'}</strong><small>{member.user_id}</small></span><button className="text-button real-danger" type="button" disabled={busy} onClick={() => removeMember(member.user_id)}>Quitar acceso</button></div>)}
          </div>
          <form className="platform-user-form" onSubmit={addMember}>
            <label><span>User UID de Supabase</span><input value={userId} onChange={(event) => setUserId(event.target.value)} required /></label>
            <label><span>Permiso</span><select value={role} onChange={(event) => setRole(event.target.value === 'admin' ? 'admin' : 'employee')}><option value="employee">Personal</option><option value="admin">Administrador</option></select></label>
            <button className="button button-primary" type="submit" disabled={busy}><Plus size={15} />Asignar acceso</button>
          </form>
        </aside>}
      </div>
    </main>
  )
}
