import { after, test } from 'node:test'
import assert from 'node:assert/strict'

const originalFetch = globalThis.fetch
const originalDeno = globalThis.Deno
const env = {
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
  RESEND_API_KEY: 'test-resend-key',
  CAMPAIGN_CRON_SECRET: 'test-cron-secret-at-least-32-characters',
}
let handler
globalThis.Deno = { env: { get: (name) => env[name] }, serve: (fn) => { handler = fn } }
after(() => {
  globalThis.fetch = originalFetch
  globalThis.Deno = originalDeno
})

const payload = {
  customer_name: 'Ada', business_name: 'Local', language: 'es',
  reward_description: 'Premio', expires_at: '2026-12-30', email_subject: 'Hola {{nombre}}',
  email_preheader: 'Tenemos un regalo', email_body: '{{premio}}', email_button_text: 'Cupones',
  unsubscribe_token: 'a0000000-0000-4000-8000-000000000001', logo_path: null, card_image_path: null,
}

test('sender rejects unauthenticated calls and sends one queued email with idempotency', async () => {
  await import('../functions/send-campaigns/index.ts')
  globalThis.fetch = () => { throw new Error('Unexpected request') }
  assert.equal((await handler(new Request('https://function.test', { method: 'POST' }))).status, 401)

  const calls = []
  let claims = 0
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options })
    if (String(url).endsWith('/prepare_campaign_email_deliveries')) return Response.json(1)
    if (String(url).endsWith('/claim_campaign_email_delivery')) {
      claims += 1
      return Response.json(claims === 1 ? [{ delivery_id: 'delivery-1', recipient: 'ada@example.test', payload }] : [])
    }
    if (String(url) === 'https://api.resend.com/emails') return Response.json({ id: 'resend-1' })
    if (String(url).endsWith('/complete_campaign_email_delivery')) return new Response(null, { status: 204 })
    throw new Error('Unexpected request')
  }
  const result = await handler(new Request('https://function.test', { method: 'POST', headers: { Authorization: `Bearer ${env.CAMPAIGN_CRON_SECRET}` } }))
  assert.equal(result.status, 200)
  assert.deepEqual(await result.json(), { queued: 1, accepted: 1 })
  const send = calls.find((call) => call.url === 'https://api.resend.com/emails')
  assert.equal(send.options.headers['Idempotency-Key'], 'campaign/delivery-1')
  const email = JSON.parse(send.options.body)
  assert.equal(email.from, 'Clientuyo <premios@clientuyo.com>')
  assert.match(email.html, /clientuyo\.com\/mis-tarjetas#cupones/)
  assert.match(email.headers['List-Unsubscribe'], /campaign-unsubscribe/)
  assert.equal(JSON.parse(calls.find((call) => call.url.endsWith('/complete_campaign_email_delivery')).options.body).p_provider_id, 'resend-1')
})

test('sender records provider failures for attention instead of claiming success', async () => {
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options })
    if (String(url).endsWith('/prepare_campaign_email_deliveries')) return Response.json(1)
    if (String(url).endsWith('/claim_campaign_email_delivery')) return Response.json([{ delivery_id: 'delivery-2', recipient: 'ada@example.test', payload }])
    if (String(url) === 'https://api.resend.com/emails') return new Response('Rate limited', { status: 429 })
    if (String(url).endsWith('/complete_campaign_email_delivery')) return Response.json(null)
    throw new Error('Unexpected request')
  }
  const result = await handler(new Request('https://function.test', { method: 'POST', headers: { Authorization: `Bearer ${env.CAMPAIGN_CRON_SECRET}` } }))
  assert.equal(result.status, 502)
  const completed = JSON.parse(calls.find((call) => call.url.endsWith('/complete_campaign_email_delivery')).options.body)
  assert.equal(completed.p_provider_id, null)
  assert.match(completed.p_error, /429/)
})

test('unsubscribe accepts only a valid token on POST and calls the protected RPC', async () => {
  await import('../functions/campaign-unsubscribe/index.ts')
  assert.equal((await handler(new Request('https://function.test?token=bad', { method: 'POST' }))).status, 400)
  assert.equal((await handler(new Request('https://function.test', { method: 'GET' }))).status, 405)
  let call
  globalThis.fetch = async (url, options) => { call = { url: String(url), options }; return Response.json(null) }
  const result = await handler(new Request(`https://function.test?token=${payload.unsubscribe_token}`, { method: 'POST' }))
  assert.equal(result.status, 200)
  assert.match(call.url, /unsubscribe_campaign_email$/)
  assert.equal(JSON.parse(call.options.body).p_token, payload.unsubscribe_token)
})
