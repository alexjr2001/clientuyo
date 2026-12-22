function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}

function interpolate(text, payload) {
  return text.replace(/{{(nombre|negocio|premio)}}/g, (_, field) => ({
    nombre: payload.customer_name,
    negocio: payload.business_name,
    premio: payload.reward_description,
  })[field])
}

function imageUrl(baseUrl, path) {
  if (!path) return null
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  return `${baseUrl}/storage/v1/object/public/business-images/${encoded}`
}

export function renderCampaignEmail(payload, supabaseUrl) {
  const fields = ['customer_name', 'business_name', 'language', 'reward_description', 'expires_at',
    'email_subject', 'email_preheader', 'email_body', 'email_button_text', 'unsubscribe_token']
  if (!payload || !fields.every((field) => typeof payload[field] === 'string')
    || !['es', 'de'].includes(payload.language)
    || !/^[0-9a-f-]{36}$/i.test(payload.unsubscribe_token)
    || !['logo_path', 'card_image_path'].every((field) => payload[field] === null || typeof payload[field] === 'string')) {
    throw new Error('Invalid campaign email payload')
  }
  const baseUrl = new URL(supabaseUrl)
  if (baseUrl.protocol !== 'https:' || baseUrl.pathname !== '/' || baseUrl.search || baseUrl.hash) {
    throw new Error('Invalid Supabase URL')
  }
  const de = payload.language === 'de'
  const url = 'https://clientuyo.com/mis-tarjetas#cupones'
  const unsubscribe = `https://clientuyo.com/baja?token=${encodeURIComponent(payload.unsubscribe_token)}&lang=${payload.language}`
  const unsubscribePost = `${baseUrl.origin}/functions/v1/campaign-unsubscribe?token=${encodeURIComponent(payload.unsubscribe_token)}`
  const subject = interpolate(payload.email_subject, payload).replace(/[\r\n]+/g, ' ')
  const preheader = interpolate(payload.email_preheader, payload)
  const body = interpolate(payload.email_body, payload)
  const button = interpolate(payload.email_button_text, payload) || (de ? 'Meine Gutscheine' : 'Ver mis cupones')
  const expiration = payload.expires_at.split('-').reverse().join('/')
  const expiryLabel = de ? 'Gültig bis' : 'Válido hasta'
  const unsubscribeLabel = de ? 'Werbung abbestellen' : 'Dejar de recibir promociones'
  const logo = imageUrl(baseUrl.origin, payload.logo_path)
  const cover = imageUrl(baseUrl.origin, payload.card_image_path)
  const html = `<!doctype html><html><body style="margin:0;background:#f4f6f1;font-family:Arial,sans-serif;color:#253126">
<span style="display:none;max-height:0;overflow:hidden">${escapeHtml(preheader)}</span>
<div style="max-width:600px;margin:24px auto;background:#fff;border-radius:12px;overflow:hidden">
<div style="padding:24px">${logo ? `<img src="${escapeHtml(logo)}" alt="" width="48" style="vertical-align:middle;border-radius:8px;margin-right:10px">` : ''}<strong>${escapeHtml(payload.business_name)}</strong></div>
${cover ? `<img src="${escapeHtml(cover)}" alt="" style="display:block;width:100%;height:auto">` : ''}
<div style="padding:24px"><h1 style="font-size:24px">${escapeHtml(subject)}</h1>
<p style="white-space:pre-line;line-height:1.6">${escapeHtml(body)}</p>
<p><strong>${escapeHtml(payload.reward_description)}</strong><br>${expiryLabel}: ${escapeHtml(expiration)}</p>
<p><a href="${url}" style="display:inline-block;background:#345326;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px">${escapeHtml(button)}</a></p>
</div></div><p style="text-align:center;font-size:12px;color:#667"><a href="${escapeHtml(unsubscribe)}">${unsubscribeLabel}</a></p></body></html>`
  const text = `${body}\n\n${payload.reward_description}\n${expiryLabel}: ${expiration}\n\n${button}: ${url}\n\n${unsubscribeLabel}: ${unsubscribe}`
  return { subject, html, text, unsubscribePost }
}
