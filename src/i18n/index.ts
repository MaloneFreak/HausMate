import { signal } from '@preact/signals'
import { addDays, daysBetween, today as dayIn } from '../../shared/dates'
import type { Label, Lang } from '../../shared/types'
import { LANGS } from '../../shared/types'
import { stored } from '../storage'
import en, { type MessageKey, type Messages } from './en'

/** Every language in its own words, so people find theirs. */
export const LANG_NAMES: Record<Lang, string> = {
  en: 'English', pt: 'Português', de: 'Deutsch', es: 'Español', kn: 'ಕನ್ನಡ', bn: 'বাংলা',
}
const LOCALES: Record<Lang, string> = {
  en: 'en-GB', pt: 'pt-BR', de: 'de-DE', es: 'es-ES', kn: 'kn-IN', bn: 'bn-BD',
}

// Only the language in use is downloaded. English ships with the app as the fallback.
const loaders: Record<Exclude<Lang, 'en'>, () => Promise<{ default: Messages }>> = {
  pt: () => import('./pt'),
  de: () => import('./de'),
  es: () => import('./es'),
  kn: () => import('./kn'),
  bn: () => import('./bn'),
}
const loaded: Partial<Record<Lang, Messages>> = { en }

export const lang = signal<Lang>('en')
const locale = () => LOCALES[lang.value]

const isLang = (value: unknown): value is Lang => LANGS.includes(value as Lang)

/** What this device was set to, or else the first browser language the app speaks. */
export function preferredLang(): Lang {
  const chosen = stored.get('lang')
  if (isLang(chosen)) return chosen
  return navigator.languages.map((tag) => tag.slice(0, 2)).find(isLang) ?? 'en'
}

export async function switchLang(next: Lang, { remember = false } = {}) {
  if (next !== 'en') loaded[next] ??= (await loaders[next]()).default
  lang.value = next
  document.documentElement.lang = LOCALES[next]
  if (remember) stored.set('lang', next)
}

type Vars = Record<string, string | number>

export function t(key: MessageKey, vars: Vars = {}): string {
  const message = (loaded[lang.value] ?? en)[key]
  const text = typeof message === 'string'
    ? message
    : new Intl.PluralRules(locale()).select(Number(vars.n)) === 'one' ? message.one : message.other
  return text.replace(/\{(\w+)\}/g, (_, name) => written(vars[name] ?? ''))
}

/** Bengali has its own digits. Dates and prices use them, so counts have to as well. */
const written = (value: string | number) =>
  typeof value === 'number' ? new Intl.NumberFormat(locale(), { useGrouping: false }).format(value) : value

/** A preset in the reader's language, or the words someone typed. */
export const named = (label: Label) => (label in en ? t(label as MessageKey) : label)

export const list = (words: string[]) => new Intl.ListFormat(locale(), { type: 'conjunction' }).format(words)
export const places = (labels: Label[]) => list(labels.map(named))

export const money = (cents: number, currency: string) =>
  new Intl.NumberFormat(locale(), { style: 'currency', currency }).format(cents / 100)

export const plainPrice = (cents: number) =>
  new Intl.NumberFormat(locale(), { minimumFractionDigits: 2, useGrouping: false }).format(cents / 100)

// --- Days ----------------------------------------------------------------------

const relative = (days: number) => new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' }).format(days, 'day')

/** Day strings are read as noon UTC and shown in UTC, so they never slip to a neighbour. */
export const day = (value: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale(), { ...options, timeZone: 'UTC' }).format(new Date(value + 'T12:00:00Z'))

/** "today", "tomorrow", "Saturday", "Sat, 9 Jan" or "2 days late". */
export function due(date: string, now: string) {
  const days = daysBetween(now, date)
  if (days < 0) return t('chore.late', { n: -days })
  if (days < 2) return relative(days)
  return day(date, days < 7 ? { weekday: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' })
}

/** When something happened, seen from the house's own calendar. */
export function ago(moment: string, now: string, timeZone: string) {
  const date = dayIn(timeZone, new Date(moment))
  const days = daysBetween(date, now)
  return days < 7 ? relative(-days) : day(date, { day: 'numeric', month: 'short' })
}

/** "20:00 to 02:00", with the local way of writing the time. */
export function clock(localTime: string) {
  return new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(new Date(localTime + ':00Z'))
}

/** The coming Sunday, or the one after if today is Sunday: a kind first deadline. */
export function comingSunday(now: string) {
  const weekday = new Date(now + 'T00:00:00Z').getUTCDay()
  return addDays(now, 7 - weekday)
}
