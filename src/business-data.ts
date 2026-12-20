import { getSupabaseClient } from './supabase'

export type Customer = { id: string; name: string }
export type Visit = { id: string; customer_id: string; visit_date: string; spend: number; points: number }
export type Reward = { id: string; name: string; points_required: number }
export type PointRewardRedemption = { id: string; customer_id: string; reward_id: string; reward_name: string; points_spent: number; branch_id: string; created_at: string }
export type VisitRewardRedemption = { id: string; customer_id: string; branch_id: string; created_at: string }
export type VisitRewardProgram = { name: string; visits_required: number }
export type VisitRewardProgress = { reward_name: string; visits_required: number; visits_total: number; available: number }
export type CustomerPointReward = { reward_id: string; reward_name: string; points_required: number; points_remaining: number }
export type VisitSummary = { visits: number; points: number; lastVisit: string }

export function summarizeVisits(visits: Visit[], redemptions: PointRewardRedemption[] = []): Map<string, VisitSummary> {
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
  for (const redemption of redemptions) {
    const summary = summaries.get(redemption.customer_id)
    if (summary) summary.points -= redemption.points_spent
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
  const [customers, visits, pointRedemptions, visitRedemptions] = await Promise.all([
    loadAll((offset) => client.from('customers').select('id, name', { count: 'exact' }).eq('business_id', businessId).order('name').order('id').range(offset, offset + 499).overrideTypes<Customer[], { merge: false }>()),
    loadAll((offset) => client.from('visits').select('id, customer_id, visit_date, spend, points', { count: 'exact' }).eq('business_id', businessId).order('visit_date', { ascending: false }).order('id').range(offset, offset + 499).overrideTypes<Visit[], { merge: false }>()),
    loadAll((offset) => client.from('point_reward_redemptions').select('id, customer_id, reward_id, reward_name, points_spent, branch_id, created_at', { count: 'exact' }).eq('business_id', businessId).order('created_at', { ascending: false }).range(offset, offset + 499).overrideTypes<PointRewardRedemption[], { merge: false }>()),
    loadAll((offset) => client.from('visit_reward_redemptions').select('id, customer_id, branch_id, created_at', { count: 'exact' }).eq('business_id', businessId).order('created_at', { ascending: false }).range(offset, offset + 499).overrideTypes<VisitRewardRedemption[], { merge: false }>()),
  ])
  return { customers, visits, pointRedemptions, visitRedemptions }
}

export async function loadCustomerPointBalance(businessId: string, customerId: string): Promise<number> {
  const { data, error } = await getSupabaseClient().rpc('get_customer_points', { p_business_id: businessId, p_customer_id: customerId }).overrideTypes<number, { merge: false }>()
  if (error) throw error
  if (typeof data !== 'number' || !Number.isSafeInteger(data) || data < 0) throw new Error('Supabase returned an invalid point balance.')
  return data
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
