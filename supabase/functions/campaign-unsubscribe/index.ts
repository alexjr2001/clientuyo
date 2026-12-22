const supabaseUrl = Deno.env.get('SUPABASE_URL')
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors })
  if (!supabaseUrl || !serviceKey) return new Response('Service unavailable', { status: 503, headers: cors })
  const token = new URL(request.url).searchParams.get('token')
  if (!token || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) {
    return new Response('Invalid link', { status: 400, headers: cors })
  }
  try {
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/unsubscribe_campaign_email`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_token: token }),
      signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) {
      console.error('Campaign unsubscribe failed with HTTP', response.status)
      return new Response('Could not unsubscribe', { status: response.status === 400 ? 400 : 502, headers: cors })
    }
    return new Response('Unsubscribed', { headers: cors })
  } catch (error) {
    console.error('Campaign unsubscribe failed:', error instanceof Error ? error.name : 'Unknown error')
    return new Response('Could not unsubscribe', { status: 502, headers: cors })
  }
})
