import { computed, signal } from '@preact/signals'
import type { Completion, HouseState, Lang, Member } from '../shared/types'
import { call, Refused } from './api'
import { switchLang, t } from './i18n'
import type { MessageKey } from './i18n/en'
import { stored } from './storage'

// --- The house ------------------------------------------------------------------

/** undefined: still loading. null: this device is not signed in. */
export const state = signal<HouseState | null | undefined>(undefined)
export const offline = signal(false)

/** For screens inside the house, where there always is one. */
export const house = computed(() => state.value!)
export const me = computed(() => house.value.members.find((m) => m.id === house.value.me)!)
export const residents = computed(() => house.value.members.filter((m) => m.active))

const unknown: Member = { id: '', name: '?', color: 0, lang: 'en', is_admin: false, active: false, balance: 0 }
export const person = (id: string | null | undefined) => house.value.members.find((m) => m.id === id) ?? unknown

type Answer = HouseState | { left: true } | { unchanged: true }

function accept(answer: Answer) {
  offline.value = false
  if ('left' in answer) state.value = null
  else if ('house' in answer) {
    state.value = answer
    if (!stored.get('lang')) void switchLang(answer.members.find((m) => m.id === answer.me)!.lang)
  }
}

export async function refresh() {
  try {
    const known = state.value?.house.version
    accept(await call<Answer>('GET', '/state' + (known ? '?v=' + known : '')))
  } catch (error) {
    const code = error instanceof Refused ? error.code : 'server'
    if (code === 'signed_out') state.value = null
    else offline.value = true
  }
}

/** Sends one change. The answer is the whole new state, so every screen is right at once. */
export async function act(method: string, path: string, body?: unknown) {
  try {
    accept(await call<Answer>(method, path, body))
    return true
  } catch (error) {
    explain(error)
    if (error instanceof Refused && ['already_done', 'not_found', 'signed_out'].includes(error.code)) void refresh()
    return false
  }
}

/** Marks a chore as done and offers to take that back. */
export async function finish(choreId: string, photo?: Blob) {
  const chore = house.value.chores.find((c) => c.id === choreId)
  if (!chore) return
  let photo_id: string | undefined
  if (photo) {
    try {
      photo_id = (await call<{ id: string }>('POST', '/photos', photo)).id
    } catch (error) {
      return explain(error)
    }
  }
  if (!(await act('POST', `/chores/${choreId}/done`, { turn: chore.turn, photo_id }))) return
  const done: Completion | undefined = house.value.chores.find((c) => c.id === choreId)?.history[0]
  say(t('chore.done'), done && {
    label: t('chore.undo'),
    run: () => act('POST', `/completions/${done.id}/reopen`),
  })
}

export async function chooseLang(next: Lang) {
  await switchLang(next, { remember: true })
  if (state.value) await act('PATCH', '/me', { lang: next })
}

// --- Short messages at the bottom -------------------------------------------------

interface Toast { text: string; action?: { label: string; run: () => unknown } }
export const toast = signal<Toast | null>(null)
let timer: ReturnType<typeof setTimeout>

export function say(text: string, action?: Toast['action']) {
  clearTimeout(timer)
  toast.value = { text, action }
  timer = setTimeout(() => { toast.value = null }, action ? 7000 : 4000)
}

export function explain(error: unknown) {
  const code = error instanceof Refused ? error.code : 'server'
  if (!(error instanceof Refused)) console.error(error)
  say(t(`error.${code}` as MessageKey))
}

// --- Which screen is open -----------------------------------------------------------

export const TABS = ['home', 'clean', 'trash', 'shop', 'party'] as const
export type Screen = (typeof TABS)[number] | 'house'

export const screen = signal<Screen>('home')
/** The invite code when the app was opened through /join/CODE. */
export const invite = signal<string | null>(null)
let usesUrl = false

const readUrl = () => {
  const [first, second] = location.pathname.split('/').filter(Boolean)
  invite.value = first === 'join' && second ? second : null
  screen.value = [...TABS, 'house' as const].find((name) => name === first) ?? 'home'
}

export function followUrl() {
  usesUrl = true
  readUrl()
  addEventListener('popstate', readUrl)
}

export function go(next: Screen) {
  invite.value = null
  if (usesUrl && next !== screen.value) history.pushState(null, '', next === 'home' ? '/' : '/' + next)
  screen.value = next
  scrollTo(0, 0)
}

/** After joining, a reload must not ask to join again. */
export function forgetInvite() {
  invite.value = null
  if (usesUrl) history.replaceState(null, '', '/')
}
