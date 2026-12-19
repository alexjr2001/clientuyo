import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, Check, Plus } from 'lucide-react'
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
    imagesPending: 'La carga de imágenes de la tarjeta aún no está disponible.',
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
    imagesPending: 'Das Hochladen von Kartenbildern ist noch nicht verfügbar.',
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
  const [branchName, setBranchName] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const t = words[language]

  useEffect(() => {
    setName(business.name)
    setBusinessLanguage(business.language)
    setCardColor(business.card_color)
    setBranchName('')
    setNotice('')
    setError('')
  }, [business.id, business.name, business.language, business.card_color])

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
      const updates = operator
        ? { name: name.trim(), card_color: cardColor, language: businessLanguage }
        : { name: name.trim(), card_color: cardColor }
      const { error: saveError } = await getSupabaseClient().from('businesses').update(updates).eq('id', business.id).select('id').single()
      if (saveError) throw saveError
    }, t.saved)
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
            </div>
            <p className="real-muted">{t.imagesPending}</p>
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
