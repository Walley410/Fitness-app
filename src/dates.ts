const pad = (n: number) => String(n).padStart(2, '0')

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const WEEKDAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function iso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function today(): string {
  return iso(new Date())
}

export function addDays(s: string, n: number): string {
  const d = parseIso(s)
  d.setDate(d.getDate() + n)
  return iso(d)
}

/** 0 = Monday ... 6 = Sunday */
export function weekdayIdx(s: string): number {
  return (parseIso(s).getDay() + 6) % 7
}

export function mondayOf(s: string): string {
  return addDays(s, -weekdayIdx(s))
}

/** Whole days from a to b (b - a). */
export function diffDays(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000)
}

export function fmt(s: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }): string {
  return parseIso(s).toLocaleDateString(undefined, opts)
}

export function fmtLong(s: string): string {
  return fmt(s, { weekday: 'short', month: 'short', day: 'numeric' })
}
