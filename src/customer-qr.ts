export function customerQrValue(businessId: string, customerId: string): string {
  return `clientuyo:business:${businessId}:customer:${customerId}`
}

export function parseCustomerQr(value: string, businessId: string): string | null {
  const match = /^clientuyo:business:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):customer:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(value.trim())
  return match && match[1].toLowerCase() === businessId.toLowerCase() ? match[2] : null
}
