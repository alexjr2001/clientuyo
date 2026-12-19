export function formatRelativeDay(date: string, now: Date, locale: string): string {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const visit = new Date(`${date}T00:00:00Z`).getTime()
  const days = (visit - today) / 86_400_000
  const numeric = days === 0 || days === -1 ? 'auto' : 'always'
  return new Intl.RelativeTimeFormat(locale, { numeric }).format(days, 'day')
}
