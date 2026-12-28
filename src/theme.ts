import { signal } from '@preact/signals'
import { stored } from './storage'

export const THEMES = ['auto', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

const isTheme = (value: unknown): value is Theme => THEMES.includes(value as Theme)
const saved = stored.get('theme')

/** Light or dark is a matter of this screen, so it stays on the device. "auto" follows the system. */
export const theme = signal<Theme>(isTheme(saved) ? saved : 'auto')

function apply() {
  const root = document.documentElement
  if (theme.value === 'auto') delete root.dataset.theme
  else root.dataset.theme = theme.value
  // The bar around the app on phones takes the colour of the yellow field.
  const colors = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
  for (const meta of colors) {
    const dark = theme.value === 'auto' ? meta.media.includes('dark') : theme.value === 'dark'
    meta.content = dark ? '#2c2612' : '#ffd43b'
  }
}

export function chooseTheme(next: Theme) {
  theme.value = next
  stored.set('theme', next)
  apply()
}

/** At the start only an explicit choice counts, so a page around the app can still set its own theme. */
export const startTheme = () => { if (theme.value !== 'auto') apply() }
