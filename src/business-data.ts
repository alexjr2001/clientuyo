import { getSupabaseClient } from './supabase'

export type Customer = { id: string; name: string }
export type Visit = { id: string; customer_id: string; visit_date: string; spend: number; points: number }
export type Reward = { id: string; name: string; points_required: number }
export type VisitRewardProgram = { name: string; visits_required: number }
export type VisitRewardProgress = { reward_name: string; visits_required: number; visits_total: number; available: number }
export type VisitSummary = { visits: number; points: number; lastVisit: string }

export function summarizeVisits(visits: Visit[]): Map<string, VisitSummary> {
  const summaries = new Map<string, VisitSummary>()
  for (const visit of visits) {
    const previous = summaries.get(visit.customer_id)
    if (previous) {
      previous.visits += 1
      previous.points += visit.points
      if (visit.visit_date > previous.lastVisit) previous.lastVisit = visit.visit_date
    } else {
      summaries.set(visit.customer_id, { visits: 1, points: visit.points, lastVisit: visit.visit_date })
    }
  }
  return summaries
}

async function loadAll<T>(fetchPage: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>): Promise<T[]> {
  const items: T[] = []
  for (;;) {
    const { data, error, count } = await fetchPage(items.length)
    if (error) throw error
    if (!data || count === null || (!data.length && items.length < count)) throw new Error('The requested list is incomplete.')
    items.push(...data)
    if (items.length >= count) return items
  }
}

export async function loadActivity(businessId: string) {
  const client = getSupabaseClient()
  const [customers, visits] = await Promise.all([
    loadAll((offset) => client.from('customers').select('id, name', { count: 'exact' }).eq('business_id', businessId).order('name').order('id').range(offset, offset + 499).overrideTypes<Customer[], { merge: false }>()),
    loadAll((offset) => client.from('visits').select('id, customer_id, visit_date, spend, points', { count: 'exact' }).eq('business_id', businessId).order('visit_date', { ascending: false }).order('id').range(offset, offset + 499).overrideTypes<Visit[], { merge: false }>()),
  ])
  return { customers, visits }
}

export async function loadRewards(businessId: string) {
  const rewards = await getSupabaseClient().from('rewards').select('id, name, points_required').eq('business_id', businessId).order('name').overrideTypes<Reward[], { merge: false }>()
  if (rewards.error) throw rewards.error
  return rewards.data
}

export async function loadVisitRewardProgram(businessId: string): Promise<VisitRewardProgram | null> {
  const result = await getSupabaseClient().from('visit_reward_programs').select('name, visits_required').eq('business_id', businessId).maybeSingle().overrideTypes<VisitRewardProgram, { merge: false }>()
  if (result.error) throw result.error
  return result.data
}

export async function loadVisitRewardProgress(businessId: string, customerId: string): Promise<VisitRewardProgress | null> {
  const result = await getSupabaseClient().rpc('get_visit_reward_progress', { p_business_id: businessId, p_customer_id: customerId }).maybeSingle().overrideTypes<VisitRewardProgress, { merge: false }>()
  if (result.error) throw result.error
  return result.data
}
