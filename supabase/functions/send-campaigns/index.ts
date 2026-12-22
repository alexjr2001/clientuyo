import { timingSafeEqual } from 'node:crypto'
import { renderCampaignEmail } from '../_shared/campaign-email.mjs'

const supabaseUrl = Deno.env.get('SUPABASE_URL')
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const resendKey = Deno.env.get('RESEND_API_KEY')
const cronSecret = Deno.env.get('CAMPAIGN_CRON_SECRET')

function authorized(header: string | null): boolean {
  if (!cronSecret || !header) return false
  const expected = new TextEncoder().encode(`Bearer ${cronSecret}`)
  const actual = new TextEncoder().encode(header)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

async function rpc(name: string, args: Record<string, unknown> = {}) {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: serviceKey!,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error(`Database ${name} returned HTTP ${response.status}`)
  if (name === 'complete_campaign_email_delivery') return null
  return await response.json()
}

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  if (!supabaseUrl || !serviceKey || !resendKey || !cronSecret || cronSecret.length < 32) {
    console.error('Campaign sender is missing required configuration')
    return new Response('Campaign sender is not configured', { status: 503 })
  }
  if (!authorized(request.headers.get('Authorization'))) return new Response('Unauthorized', { status: 401 })

  const deadline = Date.now() + 80000
  let sent = 0
  try {
    const queued = await rpc('prepare_campaign_email_deliveries')
    while (Date.now() < deadline) {
      const jobs = await rpc('claim_campaign_email_delivery')
      if (!Array.isArray(jobs)) throw new Error('Invalid delivery response')
      if (jobs.length === 0) return Response.json({ queued, accepted: sent })
      const job = jobs[0]
      if (typeof job.delivery_id !== 'string' || typeof job.recipient !== 'string') {
        throw new Error('Invalid delivery response')
      }
      let providerId: string
      try {
        const email = renderCampaignEmail(job.payload, supabaseUrl)
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': `campaign/${job.delivery_id}`,
          },
          body: JSON.stringify({
            from: 'Clientuyo <premios@clientuyo.com>',
            to: [job.recipient],
            subject: email.subject,
            html: email.html,
            text: email.text,
            headers: {
              'List-Unsubscribe': `<${email.unsubscribePost}>`,
              'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
            },
          }),
          signal: AbortSignal.timeout(20000),
        })
        if (!response.ok) throw new Error(`Resend returned HTTP ${response.status}`)
        const result = await response.json()
        if (typeof result.id !== 'string' || !result.id) throw new Error('Resend returned an invalid response')
        providerId = result.id
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown delivery error'
        await rpc('complete_campaign_email_delivery', { p_delivery_id: job.delivery_id, p_provider_id: null, p_error: message })
        console.error('Campaign delivery requires attention:', message)
        return new Response('Campaign delivery requires attention', { status: 502 })
      }
      await rpc('complete_campaign_email_delivery', { p_delivery_id: job.delivery_id, p_provider_id: providerId, p_error: null })
      sent += 1
      await new Promise((resolve) => setTimeout(resolve, 600))
    }
    console.error('Campaign sender reached its time limit; pending deliveries require another run')
    return Response.json({ error: 'Time limit reached; pending deliveries require another run', accepted: sent }, { status: 503 })
  } catch (error) {
    console.error('Campaign sender failed:', error instanceof Error ? error.message : 'Unknown error')
    return new Response('Campaign sender failed', { status: 500 })
  }
})
