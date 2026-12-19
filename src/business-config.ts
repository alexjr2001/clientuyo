export const BUSINESS_LANGUAGE: 'es' | 'de' = 'es'

export type BusinessLanguage = 'es' | 'de'

export type BusinessUser = {
  id: string
  name: string
  email: string
  role: 'admin' | 'employee'
}

export type BusinessWorkspace = {
  id: string
  name: string
  branch: string
  language: BusinessLanguage
  legacyPhoto?: string
  brand: {
    primaryColor: string
    accentColor: string
    logo?: string
    cover?: string
  }
  program: {
    type: 'visits' | 'points'
    target: number
    rewardName: string
    rewardDescription: string
  }
  users: BusinessUser[]
}

export const DEMO_BUSINESS: BusinessWorkspace = {
  id: 'cafe-morgen',
  name: 'Café Morgen',
  branch: 'Sucursal Centro',
  language: BUSINESS_LANGUAGE,
  brand: { primaryColor: '#28362d', accentColor: '#c5ec8f' },
  program: {
    type: 'visits',
    target: 10,
    rewardName: 'Café gratis',
    rewardDescription: 'Un café de la casa, por cuenta de la casa.',
  },
  users: [
    { id: 'alex-rivera', name: 'Alex Rivera', email: 'alex@example.test', role: 'admin' },
    { id: 'empleado-demo', name: 'María López', email: 'maria@example.test', role: 'employee' },
  ],
}
