import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderCampaignEmail } from '../functions/_shared/campaign-email.mjs'

const payload = {
  customer_name: '<img src=x onerror=alert(1)>',
  business_name: 'Pan & Café',
  language: 'es',
  reward_description: '10% <gratis>',
  expires_at: '2026-12-30',
  email_subject: 'Hola {{nombre}}',
  email_preheader: 'Hola {{nombre}}',
  email_body: '{{negocio}} te ofrece {{premio}}',
  email_button_text: 'Ver cupones',
  unsubscribe_token: 'a0000000-0000-4000-8000-000000000001',
  logo_path: 'business/logo name.png',
  card_image_path: null,
}

test('email escapes business content and links to the customer coupons and unsubscribe', () => {
  const result = renderCampaignEmail(payload, 'https://test.supabase.co')
  assert.match(result.subject, /<img/)
  assert.doesNotMatch(result.html, /<img src=x onerror/)
  assert.match(result.html, /Pan &amp; Café/)
  assert.match(result.html, /10% &lt;gratis&gt;/)
  assert.match(result.html, /https:\/\/clientuyo\.com\/mis-tarjetas#cupones/)
  assert.match(result.html, /\/baja\?token=/)
  assert.match(result.html, /logo%20name\.png/)
  assert.match(result.unsubscribePost, /^https:\/\/test\.supabase\.co\/functions\/v1\/campaign-unsubscribe\?token=/)
  assert.match(result.text, /30\/12\/2026/)
})

test('email rejects malformed configuration and uses a coupon button when the label is empty', () => {
  assert.throws(() => renderCampaignEmail({ ...payload, unsubscribe_token: 'invalid' }, 'https://test.supabase.co'))
  assert.throws(() => renderCampaignEmail(payload, 'http://test.supabase.co'))
  assert.match(renderCampaignEmail({ ...payload, email_button_text: '' }, 'https://test.supabase.co').html, /Ver mis cupones/)
})
