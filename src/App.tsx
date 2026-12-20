import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import type { ComponentType, CSSProperties, FormEvent } from 'react'
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Gift,
  LayoutDashboard,
  Megaphone,
  Menu,
  Palette,
  Plus,
  Pencil,
  QrCode,
  Search,
  Settings2,
  Store,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react'
import { BusinessSettings, CustomerPortal, QrScanner } from './Extensions'
import type { BusinessBrand, LoyaltyProgram } from './Extensions'
import { DEMO_BUSINESS } from './business-config'
import type { BusinessUser, BusinessWorkspace } from './business-config'
import Platform from './Platform'

const CustomerAccess = lazy(() => import('./CustomerAccess'))

type Language = 'es' | 'de'
type Section = 'overview' | 'customers' | 'loyalty' | 'campaigns' | 'clientCard' | 'branding'
type Customer = {
  id: string
  name: string
  email: string
  phone: string
  birthDate: string
  marketingConsent: boolean
  status: 'active' | 'inactive'
  visits: number
  points: number
  lastPointsEarned: number
  lastVisit: string
  initials: string
  color: string
  visitedToday: boolean
}

const copy = {
  es: {
    demo: 'Vista de demostración',
    workspace: 'ESPACIO DE TRABAJO',
    overview: 'Resumen',
    customers: 'Clientes',
    loyalty: 'Fidelización',
    campaigns: 'Campañas',
    clientCard: 'Vista cliente',
    branding: 'Personalizar',
    help: 'Centro de ayuda',
    settings: 'Configuración',
    location: 'Café Morgen',
    locationSub: 'Sucursal Centro',
    hello: 'Buenos días, Alex',
    overviewIntro: 'Aquí tienes lo que está pasando con tu negocio.',
    todayPrefix: 'Hoy',
    newVisit: 'Registrar visita',
    customersTotal: 'Clientes totales',
    comparedMonth: 'vs. mes pasado',
    visitsMonth: 'Visitas este mes',
    visitsThisWeek: 'visitas esta semana',
    returnRate: 'Tasa de retorno',
    returningCustomers: 'clientes que regresaron',
    rewardsRedeemed: 'Premios canjeados',
    thisMonth: 'este mes',
    visitsActivity: 'Actividad de visitas',
    visitsByMonth: 'Visitas por mes',
    lastSixMonths: 'Últimos 6 meses',
    mon: 'Lun',
    tue: 'Mar',
    wed: 'Mié',
    thu: 'Jue',
    fri: 'Vie',
    sat: 'Sáb',
    sun: 'Dom',
    topCustomers: 'Clientes frecuentes',
    topCustomersSub: 'Quienes más vuelven',
    visits: 'visitas',
    seeAll: 'Ver todos',
    recentCustomers: 'Clientes recientes',
    recentCustomersSub: 'Actividad de tus clientes',
    allCustomers: 'Todos los clientes',
    customer: 'Cliente',
    lastVisit: 'Última visita',
    progress: 'Progreso',
    active: 'Activo',
    inactive: 'Inactivo',
    customerStatus: 'Estado',
    todayLabel: 'Hoy',
    yesterday: 'Ayer',
    daysAgo: 'días',
    search: 'Buscar clientes...',
    searchShort: 'Buscar',
    loyaltyTitle: 'Tu programa de fidelización',
    loyaltyIntro: 'Un pequeño incentivo puede ser el motivo para volver.',
    stampProgram: 'Tarjeta de visitas',
    rewardAt: 'Recompensa al llegar a',
    visitsCount: 'visitas',
    rewardName: 'Café gratis',
    rewardDesc: 'Un café de la casa, por cuenta de la casa.',
    progressLabel: 'Progreso promedio de clientes',
    points: 'puntos',
    campaignsTitle: 'Campañas',
    comingSoon: 'Muy pronto',
    campaignsIntro: 'Herramientas para volver a conectar con tus clientes.',
    campaignsBody: 'Prepara promociones de cumpleaños y campañas para clientes que hace tiempo no te visitan.',
    launchPhase: 'Incluido en una próxima etapa del producto.',
    demoNotice: 'Los datos mostrados son de demostración. Ninguna acción se guarda todavía.',
    modalTitle: 'Registrar una visita',
    modalIntro: 'La cámara buscará el QR personal de la tarjeta Clientuyo.',
    alreadyVisited: 'Este cliente ya tiene una visita registrada hoy.',
    visitSaved: 'Visita de demostración registrada',
    close: 'Cerrar',
    language: 'Idioma',
    localeEs: 'Español',
    localeDe: 'Deutsch',
    customerCount: '4 clientes',
    dueNext: 'Próximo premio',
    almostThere: 'Casi lo tienes',
    notification: 'Notificaciones',
    months: ['Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    addCustomer: 'Nuevo cliente',
    editCustomer: 'Editar cliente',
    deleteCustomer: 'Eliminar cliente',
    deletePrompt: '¿Seguro que quieres eliminar a este cliente? Esta acción no se puede deshacer.',
    customerName: 'Nombre completo',
    customerEmail: 'Correo electrónico',
    customerPhone: 'Teléfono',
    birthday: 'Fecha de nacimiento',
    marketingConsent: 'Acepta recibir comunicaciones comerciales',
    saveCustomer: 'Guardar cliente',
    cancel: 'Cancelar',
    customerSaved: 'Cliente guardado en esta demo',
    customerDeleted: 'Cliente eliminado en esta demo',
    customerRequired: 'Introduce un nombre y un correo válido.',
    cardPreview: 'Ver tarjeta',
    scanFailed: 'No se pudo validar el QR.',
    brandSaved: 'Personalización actualizada',
    visitInstructions: 'Escanea el QR para identificar al cliente y luego introduce el importe de la compra.',
    customerIdentified: 'Cliente identificado',
    purchaseAmount: 'Importe de la compra (€)',
    pointsAwarded: 'Puntos que se añadirán',
    confirmVisit: 'Confirmar visita',
    scanAgain: 'Escanear otro QR',
    visitPointsSaved: 'Puntos añadidos',
    invalidPurchase: 'Introduce un importe mayor que cero.',
    campaignCreate: 'Crear campaña',
    campaignName: 'Nombre de la campaña',
    campaignSegment: 'Destinatarios',
    segmentAll: 'Todos los clientes',
    segmentInactive: 'Clientes inactivos',
    segmentBirthday: 'Cumpleaños',
    segmentRegular: 'Clientes frecuentes',
    campaignChannel: 'Canal',
    channelEmail: 'Correo electrónico',
    channelWhatsapp: 'WhatsApp',
    campaignMessage: 'Mensaje',
    campaignSchedule: 'Programar para',
    campaignDraft: 'Borrador',
    campaignEmpty: 'Todavía no hay campañas',
    campaignEmptyHelp: 'Crea una campaña para preparar una promoción para tus clientes.',
    campaignDemoNotice: 'Las campañas se guardan como borradores en esta demostración. No se envían mensajes.',
    campaignSaved: 'Borrador de campaña creado',
    campaignRequired: 'Introduce un nombre y un mensaje para la campaña.',
    scheduleOptional: 'Opcional',
  },
  de: {
    demo: 'Demo-Ansicht',
    workspace: 'ARBEITSBEREICH',
    overview: 'Übersicht',
    customers: 'Kunden',
    loyalty: 'Treueprogramm',
    campaigns: 'Kampagnen',
    clientCard: 'Kundenansicht',
    branding: 'Personalisieren',
    help: 'Hilfe-Center',
    settings: 'Einstellungen',
    location: 'Café Morgen',
    locationSub: 'Filiale Zentrum',
    hello: 'Guten Morgen, Alex',
    overviewIntro: 'Das passiert gerade in deinem Geschäft.',
    todayPrefix: 'Heute',
    newVisit: 'Besuch erfassen',
    customersTotal: 'Kunden gesamt',
    comparedMonth: 'zum Vormonat',
    visitsMonth: 'Besuche diesen Monat',
    visitsThisWeek: 'Besuche diese Woche',
    returnRate: 'Rückkehrrate',
    returningCustomers: 'Kunden sind zurückgekehrt',
    rewardsRedeemed: 'Eingelöste Prämien',
    thisMonth: 'diesen Monat',
    visitsActivity: 'Besuchsaktivität',
    visitsByMonth: 'Besuche pro Monat',
    lastSixMonths: 'Letzte 6 Monate',
    mon: 'Mo',
    tue: 'Di',
    wed: 'Mi',
    thu: 'Do',
    fri: 'Fr',
    sat: 'Sa',
    sun: 'So',
    topCustomers: 'Stammkunden',
    topCustomersSub: 'Wer am häufigsten wiederkommt',
    visits: 'Besuche',
    seeAll: 'Alle anzeigen',
    recentCustomers: 'Neue Kunden',
    recentCustomersSub: 'Aktivität deiner Kunden',
    allCustomers: 'Alle Kunden',
    customer: 'Kunde',
    lastVisit: 'Letzter Besuch',
    progress: 'Fortschritt',
    active: 'Aktiv',
    inactive: 'Inaktiv',
    customerStatus: 'Status',
    todayLabel: 'Heute',
    yesterday: 'Gestern',
    daysAgo: 'Tagen',
    search: 'Kunden suchen...',
    searchShort: 'Suchen',
    loyaltyTitle: 'Dein Treueprogramm',
    loyaltyIntro: 'Ein kleiner Anreiz kann ein Grund sein, wiederzukommen.',
    stampProgram: 'Besuchskarte',
    rewardAt: 'Prämie ab',
    visitsCount: 'Besuchen',
    rewardName: 'Kaffee gratis',
    rewardDesc: 'Ein Kaffee aufs Haus.',
    progressLabel: 'Durchschnittlicher Kundenfortschritt',
    points: 'Punkte',
    campaignsTitle: 'Kampagnen',
    comingSoon: 'Demnächst',
    campaignsIntro: 'Tools, um mit deinen Kunden in Kontakt zu bleiben.',
    campaignsBody: 'Plane Geburtstagsangebote und Kampagnen für Kunden, die länger nicht da waren.',
    launchPhase: 'Teil einer kommenden Produktphase.',
    demoNotice: 'Die angezeigten Daten sind Demo-Daten. Änderungen werden noch nicht gespeichert.',
    modalTitle: 'Besuch erfassen',
    modalIntro: 'Die Kamera sucht nach dem persönlichen QR-Code der Clientuyo-Karte.',
    alreadyVisited: 'Für diesen Kunden wurde heute bereits ein Besuch erfasst.',
    visitSaved: 'Demo-Besuch erfasst',
    close: 'Schließen',
    language: 'Sprache',
    localeEs: 'Español',
    localeDe: 'Deutsch',
    customerCount: '4 Kunden',
    dueNext: 'Nächste Prämie',
    almostThere: 'Fast geschafft',
    notification: 'Benachrichtigungen',
    months: ['Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
    addCustomer: 'Neuen Kunden',
    editCustomer: 'Kunden bearbeiten',
    deleteCustomer: 'Kunden löschen',
    deletePrompt: 'Möchtest du diesen Kunden wirklich löschen? Dieser Vorgang kann nicht rückgängig gemacht werden.',
    customerName: 'Vollständiger Name',
    customerEmail: 'E-Mail-Adresse',
    customerPhone: 'Telefon',
    birthday: 'Geburtsdatum',
    marketingConsent: 'Einwilligung für Werbenachrichten',
    saveCustomer: 'Kunden speichern',
    cancel: 'Abbrechen',
    customerSaved: 'Kunde in dieser Demo gespeichert',
    customerDeleted: 'Kunde in dieser Demo gelöscht',
    customerRequired: 'Bitte gib einen Namen und eine gültige E-Mail-Adresse ein.',
    cardPreview: 'Karte ansehen',
    scanFailed: 'Der QR-Code konnte nicht bestätigt werden.',
    brandSaved: 'Anpassungen aktualisiert',
    visitInstructions: 'Scanne den QR-Code, um den Kunden zu erkennen, und gib danach den Einkaufsbetrag ein.',
    customerIdentified: 'Kunde erkannt',
    purchaseAmount: 'Einkaufsbetrag (€)',
    pointsAwarded: 'Punkte, die gutgeschrieben werden',
    confirmVisit: 'Besuch bestätigen',
    scanAgain: 'Anderen QR-Code scannen',
    visitPointsSaved: 'Punkte gutgeschrieben',
    invalidPurchase: 'Bitte gib einen Betrag größer als null ein.',
    campaignCreate: 'Kampagne erstellen',
    campaignName: 'Kampagnenname',
    campaignSegment: 'Empfänger',
    segmentAll: 'Alle Kunden',
    segmentInactive: 'Inaktive Kunden',
    segmentBirthday: 'Geburtstage',
    segmentRegular: 'Stammkunden',
    campaignChannel: 'Kanal',
    channelEmail: 'E-Mail',
    channelWhatsapp: 'WhatsApp',
    campaignMessage: 'Nachricht',
    campaignSchedule: 'Planen für',
    campaignDraft: 'Entwurf',
    campaignEmpty: 'Noch keine Kampagnen',
    campaignEmptyHelp: 'Erstelle eine Kampagne, um ein Angebot für deine Kunden vorzubereiten.',
    campaignDemoNotice: 'Kampagnen werden in dieser Demo als Entwürfe gespeichert. Es werden keine Nachrichten versendet.',
    campaignSaved: 'Kampagnenentwurf erstellt',
    campaignRequired: 'Bitte gib einen Kampagnennamen und eine Nachricht ein.',
    scheduleOptional: 'Optional',
  },
} satisfies Record<Language, Record<string, string | string[]>>

type Campaign = {
  id: string
  name: string
  segment: string
  channel: 'email' | 'whatsapp'
  message: string
  scheduledAt: string
}

const initialCustomers: Customer[] = [
  { id: 'cu-1042', name: 'Sofia Martínez', email: 'sofia.martinez@example.test', phone: '+34 600 123 042', birthDate: '1993-06-18', marketingConsent: true, status: 'active', visits: 18, points: 180, lastPointsEarned: 0, lastVisit: 'today', initials: 'SM', color: 'peach', visitedToday: true },
  { id: 'cu-1038', name: 'Lukas Weber', email: 'lukas.weber@example.test', phone: '+49 151 2345 1038', birthDate: '1989-11-03', marketingConsent: false, status: 'active', visits: 14, points: 140, lastPointsEarned: 0, lastVisit: 'yesterday', initials: 'LW', color: 'blue', visitedToday: false },
  { id: 'cu-1031', name: 'Emma Fischer', email: 'emma.fischer@example.test', phone: '+49 170 4567 1031', birthDate: '1997-02-14', marketingConsent: true, status: 'active', visits: 11, points: 110, lastPointsEarned: 0, lastVisit: '2', initials: 'EF', color: 'lavender', visitedToday: false },
  { id: 'cu-1024', name: 'Diego Navarro', email: 'diego.navarro@example.test', phone: '+34 610 321 024', birthDate: '1991-08-29', marketingConsent: false, status: 'active', visits: 8, points: 80, lastPointsEarned: 0, lastVisit: '4', initials: 'DN', color: 'mint', visitedToday: false },
]

const navItems: { key: Section; icon: ComponentType<{ size?: number; strokeWidth?: number }> }[] = [
  { key: 'overview', icon: LayoutDashboard },
  { key: 'customers', icon: UsersRound },
  { key: 'loyalty', icon: Gift },
  { key: 'campaigns', icon: Megaphone },
  { key: 'branding', icon: Palette },
]

const chartData = [38, 55, 45, 70, 61, 84]
const BUSINESSES_STORAGE_KEY = 'clientuyo.businesses'
const SELECTED_BUSINESS_STORAGE_KEY = 'clientuyo.selected-business'
const getPortalCustomerId = () => /^\/cliente\/(cu-[\w-]+)\/?$/.exec(window.location.pathname)?.[1] ?? null
const isBusinessWorkspace = (value: unknown): value is BusinessWorkspace => {
  if (!value || typeof value !== 'object') return false
  const business = value as Partial<BusinessWorkspace>
  return typeof business.id === 'string'
    && typeof business.name === 'string'
    && typeof business.branch === 'string'
    && (business.language === 'es' || business.language === 'de')
    && !!business.brand
    && typeof business.brand.primaryColor === 'string'
    && typeof business.brand.accentColor === 'string'
    && !!business.program
    && Array.isArray(business.users)
}
const unifyBusinessImage = (business: BusinessWorkspace): BusinessWorkspace => {
  const { photo, ...workspace } = business as BusinessWorkspace & { photo?: unknown }
  if (typeof photo !== 'string' || !photo) return workspace
  const logo = workspace.brand.logo || photo
  return {
    ...workspace,
    brand: { ...workspace.brand, logo },
    ...(photo !== logo && !workspace.legacyPhoto ? { legacyPhoto: photo } : {}),
  }
}
const readBusinesses = (): BusinessWorkspace[] => {
  const stored = window.localStorage.getItem(BUSINESSES_STORAGE_KEY)
  if (!stored) return [DEMO_BUSINESS]
  try {
    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.length && parsed.every(isBusinessWorkspace)) return parsed.map(unifyBusinessImage)
  } catch (error) {
    console.error('No se pudieron leer los negocios guardados de Clientuyo.', error)
  }
  console.error('Los negocios guardados de Clientuyo no tienen un formato válido.')
  return [DEMO_BUSINESS]
}

function App() {
  const [businesses, setBusinesses] = useState<BusinessWorkspace[]>(readBusinesses)
  const [selectedBusinessId, setSelectedBusinessId] = useState(() => window.localStorage.getItem(SELECTED_BUSINESS_STORAGE_KEY) ?? DEMO_BUSINESS.id)
  const activeBusiness = businesses.find((business) => business.id === selectedBusinessId) ?? businesses[0]
  const language = activeBusiness?.language ?? DEMO_BUSINESS.language
  const brand = activeBusiness?.brand ?? DEMO_BUSINESS.brand
  const program = activeBusiness?.program ?? DEMO_BUSINESS.program
  const businessName = activeBusiness?.name ?? DEMO_BUSINESS.name
  const branchName = activeBusiness?.branch ?? DEMO_BUSINESS.branch
  const routeCustomerId = getPortalCustomerId()
  const initialPortalCustomerId = initialCustomers.some((customer) => customer.id === routeCustomerId) ? routeCustomerId : null
  const [section, setSection] = useState<Section>(() => initialPortalCustomerId ? 'clientCard' : 'overview')
  const [customers, setCustomers] = useState(initialCustomers)
  const [query, setQuery] = useState('')
  const [visitOpen, setVisitOpen] = useState(false)
  const [visitError, setVisitError] = useState('')
  const [visitSaved, setVisitSaved] = useState(false)
  const [scannedCustomerId, setScannedCustomerId] = useState('')
  const [purchaseAmount, setPurchaseAmount] = useState('')
  const [earnedPoints, setEarnedPoints] = useState(0)
  const [scannerKey, setScannerKey] = useState(0)
  const [customerFormOpen, setCustomerFormOpen] = useState(false)
  const [customerFormId, setCustomerFormId] = useState<string | null>(null)
  const [deleteCustomerId, setDeleteCustomerId] = useState<string | null>(null)
  const [actionNotice, setActionNotice] = useState('')
  const [portalCustomerId, setPortalCustomerId] = useState(initialPortalCustomerId ?? initialCustomers[0].id)
  const [rewardRedemptions, setRewardRedemptions] = useState<Record<string, number>>({})
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [campaignFormOpen, setCampaignFormOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [persistenceError, setPersistenceError] = useState('')
  const t = copy[language]
  const formattedDate = new Intl.DateTimeFormat(language === 'es' ? 'es-ES' : 'de-DE', { day: 'numeric', month: 'long' }).format(new Date())

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    try {
      window.localStorage.setItem(BUSINESSES_STORAGE_KEY, JSON.stringify(businesses))
      window.localStorage.setItem(SELECTED_BUSINESS_STORAGE_KEY, selectedBusinessId)
      setPersistenceError('')
    } catch (error) {
      console.error('No se pudieron guardar los cambios de Clientuyo en este navegador.', error)
      setPersistenceError(language === 'es'
        ? 'No se pudieron guardar los cambios en este navegador. Prueba con imágenes más pequeñas.'
        : 'Änderungen konnten nicht in diesem Browser gespeichert werden. Verwende kleinere Bilder.')
    }
  }, [businesses, selectedBusinessId, language])

  useEffect(() => {
    const syncStoredBusinesses = (event: StorageEvent) => {
      if (event.key === BUSINESSES_STORAGE_KEY && event.newValue) {
        try {
          const parsed: unknown = JSON.parse(event.newValue)
          if (Array.isArray(parsed) && parsed.length && parsed.every(isBusinessWorkspace)) setBusinesses(parsed.map(unifyBusinessImage))
          else console.error('Die synchronisierten Clientuyo-Geschäfte haben ein ungültiges Format.')
        } catch (error) {
          console.error('Die synchronisierten Clientuyo-Geschäfte konnten nicht gelesen werden.', error)
        }
      }
      if (event.key === SELECTED_BUSINESS_STORAGE_KEY && event.newValue) setSelectedBusinessId(event.newValue)
    }
    window.addEventListener('storage', syncStoredBusinesses)
    return () => window.removeEventListener('storage', syncStoredBusinesses)
  }, [])

  useEffect(() => {
    const syncPortalRoute = () => {
      const customerId = getPortalCustomerId()
      if (customerId && customers.some((customer) => customer.id === customerId)) {
        setPortalCustomerId(customerId)
        setSection('clientCard')
      } else {
        setSection((current) => current === 'clientCard' ? 'overview' : current)
      }
    }
    window.addEventListener('popstate', syncPortalRoute)
    return () => window.removeEventListener('popstate', syncPortalRoute)
  }, [customers])

  const visibleCustomers = useMemo(
    () => customers.filter((customer) => `${customer.name} ${customer.email}`.toLowerCase().includes(query.toLowerCase())),
    [customers, query],
  )

  const openVisit = () => {
    setVisitOpen(true)
    setVisitError('')
    setVisitSaved(false)
    setScannedCustomerId('')
    setPurchaseAmount('')
    setEarnedPoints(0)
    setScannerKey((current) => current + 1)
  }

  const recordScannedVisit = useCallback((value: string) => {
    const qrMatch = /^clientuyo:customer:(cu-\d+)$/i.exec(value.trim())
    if (!qrMatch) {
      setVisitError(t.scanFailed)
      setScannerKey((current) => current + 1)
      return
    }
    const customer = customers.find((item) => item.id.toLowerCase() === qrMatch[1].toLowerCase())
    if (!customer) {
      setVisitError(language === 'es' ? 'No encontramos esa tarjeta en este negocio.' : 'Diese Karte wurde in diesem Geschäft nicht gefunden.')
      setScannerKey((current) => current + 1)
      return
    }
    if (customer.visitedToday) {
      setVisitError(t.alreadyVisited)
      setScannerKey((current) => current + 1)
      return
    }
    setScannedCustomerId(customer.id)
    setVisitError('')
  }, [customers, language, t.alreadyVisited, t.scanFailed])

  const confirmVisit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const amount = Number(purchaseAmount.replace(',', '.'))
    if (!Number.isFinite(amount) || amount <= 0) {
      setVisitError(t.invalidPurchase)
      return
    }
    const customer = customers.find((item) => item.id === scannedCustomerId)
    if (!customer || customer.visitedToday) {
      setVisitError(customer ? t.alreadyVisited : t.scanFailed)
      return
    }
    const points = Math.ceil(amount / 2)
    setCustomers((current) => current.map((item) => item.id === customer.id
      ? { ...item, visits: item.visits + 1, points: item.points + points, lastPointsEarned: points, lastVisit: 'today', visitedToday: true }
      : item))
    setEarnedPoints(points)
    setVisitSaved(true)
    setVisitError('')
  }

  const openCustomerForm = (id: string | null = null) => {
    setCustomerFormId(id)
    setCustomerFormOpen(true)
    setActionNotice('')
  }

  const saveCustomer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const name = String(formData.get('name') ?? '').trim()
    const email = String(formData.get('email') ?? '').trim()
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return
    const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
    const status: Customer['status'] = formData.get('status') === 'inactive' ? 'inactive' : 'active'
    const updated = {
      name,
      email,
      phone: String(formData.get('phone') ?? '').trim(),
      birthDate: String(formData.get('birthDate') ?? ''),
      marketingConsent: formData.get('marketingConsent') === 'on',
      status,
      initials,
    }
    if (customerFormId) {
      setCustomers((current) => current.map((customer) => customer.id === customerFormId ? { ...customer, ...updated } : customer))
    } else {
      const newCustomer: Customer = {
        id: `cu-${Date.now()}`,
        ...updated,
        visits: 0,
        points: 0,
        lastPointsEarned: 0,
        lastVisit: '',
        color: ['peach', 'blue', 'lavender', 'mint'][customers.length % 4],
        visitedToday: false,
      }
      setCustomers((current) => [newCustomer, ...current])
    }
    setCustomerFormOpen(false)
    setCustomerFormId(null)
    setActionNotice(t.customerSaved)
  }

  const deleteCustomer = () => {
    if (!deleteCustomerId) return
    setCustomers((current) => current.filter((customer) => customer.id !== deleteCustomerId))
    if (portalCustomerId === deleteCustomerId) {
      const fallback = customers.find((customer) => customer.id !== deleteCustomerId)
      if (fallback) setPortalCustomerId(fallback.id)
      else setSection('customers')
      if (window.location.pathname.startsWith('/cliente/')) window.history.replaceState({}, '', '/')
    }
    setDeleteCustomerId(null)
    setActionNotice(t.customerDeleted)
  }

  const openCustomerCard = (id: string) => {
    setPortalCustomerId(id)
    window.history.pushState({}, '', `/cliente/${id}`)
    setSection('clientCard')
  }

  const saveBusinessSettings = (nextBrand: BusinessBrand, nextProgram: LoyaltyProgram) => {
    setBusinesses((current) => current.map((business) => business.id === selectedBusinessId
      ? { ...business, brand: nextBrand, program: nextProgram }
      : business))
  }

  const selectBusiness = (id: string) => {
    setSelectedBusinessId(id)
    try {
      window.localStorage.setItem(SELECTED_BUSINESS_STORAGE_KEY, id)
      setPersistenceError('')
    } catch (error) {
      console.error('No se pudo guardar el negocio seleccionado.', error)
      setPersistenceError(language === 'es'
        ? 'No se pudo guardar el negocio seleccionado en este navegador.'
        : 'Das ausgewählte Geschäft konnte in diesem Browser nicht gespeichert werden.')
    }
  }

  const changeSection = (next: Section) => {
    if (next !== 'clientCard' && window.location.pathname.startsWith('/cliente/')) {
      window.history.pushState({}, '', '/')
    }
    setSection(next)
    setMobileNavOpen(false)
    setActionNotice('')
  }

  const activePortalCustomer = customers.find((customer) => customer.id === portalCustomerId) ?? customers[0]
  const demoCustomerToEdit = customers.find((customer) => customer.id === customerFormId)
  const loyaltyTarget = program.type === 'visits' ? program.target : 10
  const loyaltyProgress = (activePortalCustomer?.visits ?? 0) % loyaltyTarget
  if (window.location.pathname === '/acceso-cliente' || window.location.pathname === '/acceso-cliente/') {
    return <Suspense fallback={<p className="real-loading" role="status">{language === 'es' ? 'Cargando acceso…' : 'Zugang wird geladen…'}</p>}><CustomerAccess language={language} /></Suspense>
  }

  if (window.location.pathname === '/plataforma' || window.location.pathname === '/plataforma/') {
    return (
      <Platform
        businesses={businesses}
        selectedBusinessId={selectedBusinessId}
        onSelectBusiness={selectBusiness}
        onCreateBusiness={(business) => {
          setBusinesses((current) => [...current, business])
          setSelectedBusinessId(business.id)
        }}
        onUpdateBusiness={(updated) => setBusinesses((current) => current.map((business) => business.id === updated.id ? updated : business))}
        onAddUser={(businessId, user: BusinessUser) => setBusinesses((current) => current.map((business) => business.id === businessId ? { ...business, users: [...business.users, user] } : business))}
      />
    )
  }

  if (section === 'clientCard' && activePortalCustomer) {
    return (
      <CustomerPortal
        language={language}
        customer={activePortalCustomer}
        businessName={businessName}
        brand={brand}
        program={program}
        onRewardRedeem={() => setRewardRedemptions((current) => ({ ...current, [activePortalCustomer.id]: (current[activePortalCustomer.id] ?? 0) + 1 }))}
        redeemedCount={rewardRedemptions[activePortalCustomer.id] ?? 0}
      />
    )
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); changeSection('overview') }}>
          <img className="brand-mark" src="/favicon.svg" alt="" />
          <span className="brand-name">clientuyo</span>
          <span className="brand-beta">BETA</span>
        </a>
        <div className="workspace-label">{t.workspace}</div>
        <button className="location-switcher" type="button" aria-label={`${businessName}, ${branchName}`}>
          <span className="location-icon">{activeBusiness?.brand.logo ? <img src={activeBusiness.brand.logo} alt="" /> : <Store size={17} />}</span>
          <span className="location-copy"><strong>{businessName}</strong><small>{branchName}</small></span>
          <ChevronDown size={15} className="location-chevron" />
        </button>
        <nav className="primary-nav" aria-label={t.workspace}>
          <div className="nav-group-label">{t.overview.toUpperCase()}</div>
          {navItems.map(({ key, icon: Icon }) => (
            <button key={key} type="button" className={`nav-item ${section === key ? 'nav-item-active' : ''}`} onClick={() => changeSection(key)}>
              <Icon size={18} strokeWidth={1.8} />
              <span>{t[key]}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help"><CircleHelp size={17} /><span>{t.help}</span><ArrowUpRight size={14} /></div>
          <div className="user-profile">
            <div className="avatar avatar-user">AR</div>
            <div className="user-copy"><strong>Alex Rivera</strong><small>Admin</small></div>
            <Settings2 size={17} className="user-settings" aria-label={t.settings} />
          </div>
        </div>
      </aside>

      {mobileNavOpen && <button className="sidebar-scrim" aria-label={t.close} onClick={() => setMobileNavOpen(false)} />}
      <main className="main-area">
        <header className="topbar">
          <button type="button" className="icon-button mobile-menu" aria-label={language === 'es' ? 'Abrir menú' : 'Menü öffnen'} onClick={() => setMobileNavOpen(!mobileNavOpen)}><Menu size={19} /></button>
          <div className="breadcrumb"><span>{businessName}</span><span className="breadcrumb-slash">/</span><strong>{t[section]}</strong></div>
          <div className="topbar-actions">
            <span className="demo-pill"><span />{t.demo}</span>
            <button type="button" className="icon-button notification-button" aria-label={t.notification}><Bell size={18} /><i /></button>
          </div>
        </header>

        <div className="page-content">
          {persistenceError && <p className="platform-notice persistence-warning" role="alert">{persistenceError}</p>}
          {section === 'overview' && (
            <>
              <div className="page-heading">
                <div><p className="eyebrow">{t.todayPrefix}, {formattedDate}</p><h1>{t.hello}<span className="hello-spark">✳</span></h1><p className="heading-subtitle">{t.overviewIntro}</p></div>
                <button className="button button-primary" type="button" onClick={openVisit}><Plus size={17} />{t.newVisit}</button>
              </div>
              <section className="business-summary-brand">
                {brand.logo ? <img src={brand.logo} alt={businessName} /> : <span className="business-summary-placeholder"><Store size={22} /></span>}
                <div><small>{branchName}</small><strong>{businessName}</strong><span>{language === 'es' ? 'Tu espacio de fidelización' : 'Dein Treueprogramm'}</span></div>
              </section>
              <section className="metrics-grid" aria-label={t.overview}>
                <MetricCard icon={<UsersRound size={17} />} label={t.customersTotal} value="248" trend={12.8} detail={t.comparedMonth} />
                <MetricCard icon={<CalendarDays size={17} />} label={t.visitsMonth} value="1,284" trend={8.2} detail={t.visitsThisWeek} />
                <MetricCard icon={<ArrowUpRight size={17} />} label={t.returnRate} value="68.4%" trend={4.3} detail={t.returningCustomers} />
                <MetricCard icon={<Gift size={17} />} label={t.rewardsRedeemed} value="36" trend={-2.1} detail={t.thisMonth} />
              </section>

              <section className="dashboard-grid">
                <div className="panel activity-panel">
                  <div className="panel-heading">
                    <div><h2>{t.visitsActivity}</h2><p>{t.visitsByMonth}</p></div>
                    <button className="select-button" type="button">{t.lastSixMonths}<ChevronDown size={14} /></button>
                  </div>
                  <div className="chart-area" role="img" aria-label={`${t.visitsByMonth}: ${chartData.join(', ')}`}>
                    <div className="chart-y-labels"><span>200</span><span>150</span><span>100</span><span>50</span><span>0</span></div>
                    <div className="chart-main">
                      <div className="chart-grid-lines"><i /><i /><i /><i /><i /></div>
                      <div className="bar-list">{chartData.map((value, index) => (
                        <div className="bar-column" key={t.months[index]}><div className="bar-track"><span className={`bar-fill ${index === 5 ? 'bar-current' : ''}`} style={{ height: `${value}%` }} /></div><small>{t.months[index]}</small></div>
                      ))}</div>
                    </div>
                  </div>
                  <div className="chart-legend"><span /><small>{t.visits}</small><b>+18.6%</b><small>{t.comparedMonth}</small></div>
                </div>
                <div className="panel frequent-panel">
                  <div className="panel-heading">
                    <div><h2>{t.topCustomers}</h2><p>{t.topCustomersSub}</p></div>
                    <button className="icon-button tiny-button" type="button" aria-label={t.seeAll} onClick={() => changeSection('customers')}><ArrowRight size={16} /></button>
                  </div>
                  <div className="frequent-list">
                    {customers.slice().sort((a, b) => b.visits - a.visits).slice(0, 3).map((customer, index) => (
                      <div className="frequent-customer" key={customer.id}>
                        <span className={`rank rank-${index + 1}`}>{index + 1}</span><Avatar customer={customer} />
                        <span className="frequent-copy"><strong>{customer.name}</strong><small>{customer.visits} {t.visits}</small></span>
                        <span className="frequent-points">{customer.points}<small> pts</small></span>
                      </div>
                    ))}
                  </div>
                  <div className="reward-nudge"><span className="nudge-icon"><Gift size={16} /></span><span><strong>{t.dueNext}</strong><small>Sofia · 2 {t.visitsCount}</small></span><ArrowUpRight size={15} /></div>
                </div>
              </section>

              <section className="panel customers-panel">
                <div className="panel-heading customer-panel-heading">
                  <div><h2>{t.recentCustomers}</h2><p>{t.recentCustomersSub}</p></div>
                  <button className="text-button" type="button" onClick={() => changeSection('customers')}>{t.seeAll}<ArrowRight size={15} /></button>
                </div>
                <CustomerTable customers={customers.slice(0, 4)} language={language} t={t} />
              </section>
              <p className="demo-disclaimer"><CircleHelp size={14} />{t.demoNotice}</p>
            </>
          )}

          {section === 'customers' && (
            <>
              <div className="page-heading">
                <div><p className="eyebrow">{businessName}</p><h1>{t.allCustomers}</h1><p className="heading-subtitle">{customers.length} {language === 'es' ? 'clientes' : 'Kunden'}</p></div>
                <div className="heading-actions"><button className="button button-outline" type="button" onClick={() => openCustomerForm()}><Plus size={16} />{t.addCustomer}</button><button className="button button-primary" type="button" onClick={openVisit}><QrCode size={16} />{t.newVisit}</button></div>
              </div>
              <section className="panel customers-panel customer-directory">
                <div className="directory-tools">
                  <label className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.search} /><span>{t.searchShort}</span></label>
                  <button className="select-button" type="button"><Clock3 size={15} />{t.active}<ChevronDown size={14} /></button>
                </div>
                {visibleCustomers.length > 0
                  ? <CustomerTable customers={visibleCustomers} language={language} t={t} onEdit={openCustomerForm} onDelete={setDeleteCustomerId} onCard={openCustomerCard} />
                  : <div className="empty-search"><Search size={20} /><span>{t.searchShort}</span></div>}
              </section>
              {actionNotice && <p className="inline-notice" role="status"><Check size={14} />{actionNotice}</p>}
              <p className="demo-disclaimer"><CircleHelp size={14} />{t.demoNotice}</p>
            </>
          )}

          {section === 'loyalty' && (
            <>
              <div className="page-heading">
                <div><p className="eyebrow">{businessName}</p><h1>{t.loyaltyTitle}</h1><p className="heading-subtitle">{t.loyaltyIntro}</p></div>
                <button className="button button-outline" type="button"><Settings2 size={16} />{t.settings}</button>
              </div>
              <section className="loyalty-layout">
                <div className="panel loyalty-card-panel">
                  <div className="panel-heading"><div><h2>{program.type === 'visits' ? t.stampProgram : t.points}</h2><p>{t.rewardAt} {program.target} {program.type === 'visits' ? t.visitsCount : t.points}</p></div><span className="status-live"><i />{t.active}</span></div>
                  <div className="loyalty-card-preview" style={{ '--card-primary': brand.primaryColor, backgroundImage: brand.cover ? `linear-gradient(90deg, ${brand.primaryColor}f2, ${brand.primaryColor}ad), url(${brand.cover})` : undefined } as CSSProperties}>
                    <div className="loyalty-card-top">{brand.logo ? <img className="business-logo-small" src={brand.logo} alt="" /> : <span className="loyalty-logo"><Store size={14} /></span>}<span>{businessName}</span><span className="loyalty-tag">LOYALTY CLUB</span></div>
                    <div className="loyalty-card-main"><p>{program.rewardName}</p><strong>{program.target} <span>{program.type === 'visits' ? t.visitsCount : t.points}</span></strong></div>
                    <div className="stamp-row">{Array.from({ length: Math.min(loyaltyTarget, 10) }, (_, index) => <span className={index < Math.min(loyaltyProgress, 10) ? 'stamp-filled' : ''} key={index}>{index < Math.min(loyaltyProgress, 10) ? <Check size={13} /> : <span>{index + 1}</span>}</span>)}</div>
                    <div className="loyalty-card-footer"><span>{program.rewardDescription}</span><span>{loyaltyProgress} / {loyaltyTarget}</span></div>
                  </div>
                  <div className="reward-description"><span className="reward-icon"><Gift size={18} /></span><span><strong>{program.rewardName}</strong><small>{program.rewardDescription}</small></span><button className="icon-button tiny-button" aria-label={t.settings} type="button" onClick={() => changeSection('branding')}><ArrowUpRight size={16} /></button></div>
                </div>
                <div className="panel loyalty-stats-panel">
                  <div className="panel-heading"><div><h2>{t.progressLabel}</h2><p>{t.customersTotal}: 248</p></div></div>
                  <div className="average-progress"><strong>6.2</strong><span>/ 10 {t.visitsCount}</span><div className="progress-track"><span /></div></div>
                  <div className="progress-foot"><span>{t.customersTotal}</span><strong>248</strong></div>
                  <div className="progress-foot"><span>{t.dueNext}</span><strong>18</strong></div>
                  <div className="progress-foot"><span>{t.rewardsRedeemed}</span><strong>36</strong></div>
                </div>
              </section>
              <p className="demo-disclaimer"><CircleHelp size={14} />{t.demoNotice}</p>
            </>
          )}

          {section === 'branding' && (
            <>
              <div className="page-heading"><div><p className="eyebrow">{businessName}</p><h1>{language === 'es' ? 'Personaliza tu negocio' : 'Geschäft personalisieren'}</h1><p className="heading-subtitle">{language === 'es' ? 'Define la identidad y el programa que verán tus clientes.' : 'Lege Markenauftritt und Treueprogramm für deine Kunden fest.'}</p></div></div>
              <BusinessSettings language={language} businessName={businessName} brand={brand} program={program} onSave={saveBusinessSettings} />
              <p className="demo-disclaimer"><CircleHelp size={14} />{t.demoNotice}</p>
            </>
          )}

          {section === 'campaigns' && (
            <>
              <div className="page-heading"><div><p className="eyebrow">{businessName}</p><h1>{t.campaignsTitle}</h1><p className="heading-subtitle">{t.campaignsIntro}</p></div><button className="button button-primary" type="button" onClick={() => setCampaignFormOpen(true)}><Plus size={16} />{t.campaignCreate}</button></div>
              <section className="campaign-list">
                {campaigns.length === 0
                  ? <div className="panel campaign-empty"><span><Megaphone size={22} /></span><h2>{t.campaignEmpty}</h2><p>{t.campaignEmptyHelp}</p><button className="button button-outline" type="button" onClick={() => setCampaignFormOpen(true)}><Plus size={15} />{t.campaignCreate}</button></div>
                  : campaigns.map((campaign) => {
                    const segmentLabel = campaign.segment === 'inactive' ? t.segmentInactive : campaign.segment === 'birthday' ? t.segmentBirthday : campaign.segment === 'regular' ? t.segmentRegular : t.segmentAll
                    return <article className="panel campaign-card" key={campaign.id}><span className="campaign-card-icon"><Megaphone size={18} /></span><div className="campaign-card-copy"><div><h2>{campaign.name}</h2><span className="campaign-status">{t.campaignDraft}</span></div><p>{campaign.message}</p><small>{segmentLabel} · {campaign.channel === 'email' ? t.channelEmail : t.channelWhatsapp}{campaign.scheduledAt ? ` · ${new Intl.DateTimeFormat(language === 'es' ? 'es-ES' : 'de-DE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(campaign.scheduledAt))}` : ''}</small></div></article>
                  })}
              </section>
              {actionNotice && <p className="inline-notice" role="status"><Check size={14} />{actionNotice}</p>}
              <p className="demo-disclaimer"><CircleHelp size={14} />{t.campaignDemoNotice}</p>
              <p className="demo-disclaimer"><CircleHelp size={14} />{t.demoNotice}</p>
            </>
          )}
        </div>
      </main>

      {visitOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setVisitOpen(false) }}>
          <section className="visit-modal" role="dialog" aria-modal="true" aria-labelledby="visit-modal-title">
            <div className="modal-heading"><div><span className="modal-icon"><CalendarDays size={18} /></span><h2 id="visit-modal-title">{t.modalTitle}</h2></div><button className="icon-button" type="button" aria-label={t.close} onClick={() => setVisitOpen(false)}><X size={19} /></button></div>
            {visitSaved ? (
              <div className="visit-success"><span><Check size={22} /></span><strong>{t.visitSaved}</strong><p>{customers.find((customer) => customer.id === scannedCustomerId)?.name}</p><p className="visit-points-confirmation">+{earnedPoints} {t.visitPointsSaved}</p><button className="button button-primary" type="button" onClick={() => setVisitOpen(false)}>{t.close}</button></div>
            ) : (
              <div>
                {visitError && <p className="form-error" role="alert">{visitError}</p>}
                {scannedCustomerId ? (
                  <form className="purchase-form" onSubmit={confirmVisit}>
                    <div className="identified-customer"><span className="identified-customer-icon"><Check size={17} /></span><div><small>{t.customerIdentified}</small><strong>{customers.find((customer) => customer.id === scannedCustomerId)?.name}</strong></div></div>
                    <label className="setting-field"><span>{t.purchaseAmount}</span><input autoFocus type="number" inputMode="decimal" min="0.01" step="0.01" required value={purchaseAmount} onChange={(event) => setPurchaseAmount(event.target.value)} /></label>
                    <p className="points-preview"><span>{t.pointsAwarded}</span><strong>{purchaseAmount && Number(purchaseAmount.replace(',', '.')) > 0 ? Math.ceil(Number(purchaseAmount.replace(',', '.')) / 2) : 0} pts</strong></p>
                    <div className="delete-actions"><button className="button button-outline" type="button" onClick={() => { setScannedCustomerId(''); setPurchaseAmount(''); setVisitError(''); setScannerKey((current) => current + 1) }}>{t.scanAgain}</button><button className="button button-primary" type="submit"><Check size={15} />{t.confirmVisit}</button></div>
                    <div className="modal-note"><CircleHelp size={15} /><span>{t.demoNotice}</span></div>
                  </form>
                ) : (
                  <>
                    <p className="modal-intro">{t.visitInstructions}</p>
                    <QrScanner key={scannerKey} language={language} onDetected={recordScannedVisit} />
                    <div className="modal-note"><CircleHelp size={15} /><span>{t.demoNotice}</span></div>
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {customerFormOpen && (
        <CustomerFormModal
          customer={demoCustomerToEdit}
          t={t}
          onClose={() => setCustomerFormOpen(false)}
          onSubmit={saveCustomer}
        />
      )}

      {campaignFormOpen && (
        <CampaignFormModal
          t={t}
          onClose={() => setCampaignFormOpen(false)}
          onSubmit={(campaign) => {
            setCampaigns((current) => [{ ...campaign, id: `campaign-${Date.now()}` }, ...current])
            setCampaignFormOpen(false)
            setActionNotice(t.campaignSaved)
          }}
        />
      )}

      {deleteCustomerId && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeleteCustomerId(null) }}>
          <section className="visit-modal" role="dialog" aria-modal="true" aria-labelledby="delete-customer-title">
            <div className="modal-heading"><div><span className="modal-icon delete-icon"><Trash2 size={18} /></span><h2 id="delete-customer-title">{t.deleteCustomer}</h2></div><button className="icon-button" type="button" aria-label={t.close} onClick={() => setDeleteCustomerId(null)}><X size={19} /></button></div>
            <p className="modal-intro">{t.deletePrompt}</p>
            <div className="delete-actions"><button className="button button-outline" type="button" onClick={() => setDeleteCustomerId(null)}>{t.cancel}</button><button className="button button-danger" type="button" onClick={deleteCustomer}><Trash2 size={15} />{t.deleteCustomer}</button></div>
          </section>
        </div>
      )}
    </div>
  )
}

function MetricCard({ icon, label, value, trend, detail }: { icon: React.ReactNode; label: string; value: string; trend: number; detail: string }) {
  return (
    <article className="metric-card">
      <div className="metric-top"><span className="metric-icon">{icon}</span><span className={`trend ${trend > 0 ? 'trend-positive' : trend < 0 ? 'trend-negative' : 'trend-neutral'}`}>{trend > 0 ? <ArrowUpRight size={13} /> : trend < 0 ? <ArrowDownRight size={13} /> : null}{trend > 0 ? '+' : ''}{trend}%</span></div>
      <p className="metric-label">{label}</p><strong className="metric-value">{value}</strong><small className="metric-detail">{detail}</small>
    </article>
  )
}

function Avatar({ customer }: { customer: Customer }) {
  return <span className={`avatar avatar-${customer.color}`}>{customer.initials}</span>
}

function CustomerTable({ customers, language, t, onEdit, onDelete, onCard }: { customers: Customer[]; language: Language; t: (typeof copy)[Language]; onEdit?: (id: string) => void; onDelete?: (id: string) => void; onCard?: (id: string) => void }) {
  const getLastVisit = (value: string) => {
    if (!value) return '—'
    if (value === 'today') return t.todayLabel
    if (value === 'yesterday') return t.yesterday
    return language === 'es' ? `Hace ${value} ${t.daysAgo}` : `Vor ${value} ${t.daysAgo}`
  }
  return (
    <div className="table-scroll">
      <table className="customer-table">
        <thead><tr><th>{t.customer}</th><th>{t.lastVisit}</th><th>{t.progress}</th><th>{t.customerStatus}</th>{onEdit && <th aria-label={t.settings} />}</tr></thead>
        <tbody>{customers.map((customer) => (
          <tr key={customer.id}>
            <td><div className="customer-identity"><Avatar customer={customer} /><span><strong>{customer.name}</strong><small>{customer.email}</small></span></div></td>
            <td>{getLastVisit(customer.lastVisit)}</td>
            <td><span className="table-progress"><span className="mini-progress"><i style={{ width: `${Math.min(customer.visits % 10, 10) * 10}%` }} /></span><span>{customer.visits % 10}/10</span></span></td>
            <td><span className={`active-status active-status-${customer.status}`}><i />{customer.status === 'active' ? t.active : t.inactive}</span></td>
            {onEdit && onDelete && onCard && <td><div className="customer-actions"><button type="button" className="row-action" aria-label={`${t.cardPreview}: ${customer.name}`} title={t.cardPreview} onClick={() => onCard(customer.id)}><QrCode size={15} /></button><button type="button" className="row-action" aria-label={`${t.editCustomer}: ${customer.name}`} title={t.editCustomer} onClick={() => onEdit(customer.id)}><Pencil size={15} /></button><button type="button" className="row-action row-action-danger" aria-label={`${t.deleteCustomer}: ${customer.name}`} title={t.deleteCustomer} onClick={() => onDelete(customer.id)}><Trash2 size={15} /></button></div></td>}
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}

function CustomerFormModal({ customer, t, onClose, onSubmit }: { customer?: Customer; t: (typeof copy)[Language]; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="visit-modal customer-form-modal" role="dialog" aria-modal="true" aria-labelledby="customer-form-title">
        <div className="modal-heading"><div><span className="modal-icon"><UsersRound size={18} /></span><h2 id="customer-form-title">{customer ? t.editCustomer : t.addCustomer}</h2></div><button className="icon-button" type="button" aria-label={t.close} onClick={onClose}><X size={19} /></button></div>
        <form className="customer-form" onSubmit={onSubmit}>
          <label className="setting-field"><span>{t.customerName}</span><input name="name" autoComplete="name" required maxLength={120} defaultValue={customer?.name ?? ''} /></label>
          <label className="setting-field"><span>{t.customerEmail}</span><input name="email" type="email" autoComplete="email" required maxLength={254} defaultValue={customer?.email ?? ''} /></label>
          <div className="setting-row">
            <label className="setting-field"><span>{t.customerPhone}</span><input name="phone" type="tel" autoComplete="tel" maxLength={30} defaultValue={customer?.phone ?? ''} /></label>
            <label className="setting-field"><span>{t.birthday}</span><input name="birthDate" type="date" max={new Date().toISOString().slice(0, 10)} defaultValue={customer?.birthDate ?? ''} /></label>
          </div>
          <label className="setting-field"><span>{t.customerStatus}</span><select name="status" defaultValue={customer?.status ?? 'active'}><option value="active">{t.active}</option><option value="inactive">{t.inactive}</option></select></label>
          <label className="consent-field"><input name="marketingConsent" type="checkbox" defaultChecked={customer?.marketingConsent ?? false} /><span>{t.marketingConsent}</span></label>
          <p className="modal-note"><CircleHelp size={15} /><span>{t.demoNotice}</span></p>
          <div className="delete-actions"><button className="button button-outline" type="button" onClick={onClose}>{t.cancel}</button><button className="button button-primary" type="submit"><Check size={15} />{t.saveCustomer}</button></div>
        </form>
      </section>
    </div>
  )
}

function CampaignFormModal({ t, onClose, onSubmit }: { t: (typeof copy)[Language]; onClose: () => void; onSubmit: (campaign: Omit<Campaign, 'id'>) => void }) {
  const [error, setError] = useState('')
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name') ?? '').trim()
    const message = String(data.get('message') ?? '').trim()
    if (!name || !message) {
      setError(t.campaignRequired)
      return
    }
    onSubmit({
      name,
      segment: String(data.get('segment') ?? 'all'),
      channel: data.get('channel') === 'whatsapp' ? 'whatsapp' : 'email',
      message,
      scheduledAt: String(data.get('scheduledAt') ?? ''),
    })
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="visit-modal campaign-form-modal" role="dialog" aria-modal="true" aria-labelledby="campaign-form-title">
        <div className="modal-heading"><div><span className="modal-icon"><Megaphone size={18} /></span><h2 id="campaign-form-title">{t.campaignCreate}</h2></div><button className="icon-button" type="button" aria-label={t.close} onClick={onClose}><X size={19} /></button></div>
        <form className="customer-form" onSubmit={submit}>
          {error && <p className="form-error" role="alert">{error}</p>}
          <label className="setting-field"><span>{t.campaignName}</span><input name="name" required maxLength={100} /></label>
          <div className="setting-row">
            <label className="setting-field"><span>{t.campaignSegment}</span><select name="segment" defaultValue="all"><option value="all">{t.segmentAll}</option><option value="inactive">{t.segmentInactive}</option><option value="birthday">{t.segmentBirthday}</option><option value="regular">{t.segmentRegular}</option></select></label>
            <label className="setting-field"><span>{t.campaignChannel}</span><select name="channel" defaultValue="email"><option value="email">{t.channelEmail}</option><option value="whatsapp">{t.channelWhatsapp}</option></select></label>
          </div>
          <label className="setting-field"><span>{t.campaignMessage}</span><textarea name="message" rows={4} required maxLength={1000} /></label>
          <label className="setting-field"><span>{t.campaignSchedule} <small>{t.scheduleOptional}</small></span><input name="scheduledAt" type="datetime-local" /></label>
          <p className="modal-note"><CircleHelp size={15} /><span>{t.campaignDemoNotice}</span></p>
          <div className="delete-actions"><button className="button button-outline" type="button" onClick={onClose}>{t.cancel}</button><button className="button button-primary" type="submit"><Check size={15} />{t.campaignCreate}</button></div>
        </form>
      </section>
    </div>
  )
}

export default App
