// Calendar days travel as "YYYY-MM-DD" strings, so no time zone can shift them.
import type { Unit } from './types'

const DAY = 86_400_000

const toUtc = (day: string) => new Date(day + 'T00:00:00Z')
const fromUtc = (date: Date) => date.toISOString().slice(0, 10)

export const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && !isNaN(+toUtc(value)) && fromUtc(toUtc(value)) === value

export const isLocalTime = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(value) && isDay(value.slice(0, 10))

export const addDays = (day: string, n: number) => fromUtc(new Date(+toUtc(day) + n * DAY))

export const daysBetween = (from: string, to: string) => Math.round((+toUtc(to) - +toUtc(from)) / DAY)

/** Jan 31 plus one month is Feb 28 (or 29), not Mar 3. */
export function addMonths(day: string, n: number) {
  const date = toUtc(day)
  const wanted = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + n)
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
  date.setUTCDate(Math.min(wanted, last))
  return fromUtc(date)
}

/** The calendar day and the clock time in a given zone, as "YYYY-MM-DDTHH:MM". */
export function localTime(timeZone: string, at = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(at)
  const get = (type: string) => parts.find((part) => part.type === type)!.value
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}

export const today = (timeZone: string, at = new Date()) => localTime(timeZone, at).slice(0, 10)

/**
 * The next date in a schedule that is after `after`. Dates are always counted
 * from the first one, so "every month on the 31st" never drifts to the 28th.
 */
export function nextDue(anchor: string, everyN: number, unit: Unit, after: string) {
  if (anchor > after) return anchor
  if (unit === 'month') {
    let k = 1
    while (addMonths(anchor, k * everyN) <= after) k++
    return addMonths(anchor, k * everyN)
  }
  const step = everyN * (unit === 'week' ? 7 : 1)
  return addDays(anchor, (Math.floor(daysBetween(anchor, after) / step) + 1) * step)
}
