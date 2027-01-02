import { signal } from '@preact/signals'
import { render } from 'preact'
import '@fontsource-variable/gabarito'
import type { Lang } from '../shared/types'
import { App } from '../src/app'
import { setTransport } from '../src/api'
import { lang, switchLang } from '../src/i18n'
import { go, refresh, state, toast } from '../src/state'
import '../src/style.css'
import { closeSheet } from '../src/ui/sheet'
import './demo.css'
import { moveIn, ROOMMATES } from './sample'
import { startServer } from './server'

const HINT: Record<Lang, string> = {
  en: 'Demo: use the app as',
  pt: 'Demonstração: usar como',
  de: 'Demo: Nutze die App als',
  es: 'Demo: usar como',
  kn: 'ಡೆಮೊ: ಇವರಾಗಿ ಬಳಸಿ',
  bn: 'ডেমো: যার হয়ে ব্যবহার করবেন',
}
const who = signal(ROOMMATES[0].name)

const server = await startServer()
await moveIn(server)
setTransport(server.transport)

async function become({ name, lang: next }: (typeof ROOMMATES)[number]) {
  closeSheet()
  toast.value = null
  server.usePhone(name)
  who.value = name
  // Without this, the app would think it already has the newest state.
  state.value = undefined
  await switchLang(next)
  await refresh()
  go('home')
}

const Bar = () => (
  <div class="demobar">
    <span>{HINT[lang.value]}</span>
    <div>
      {ROOMMATES.map((one) => (
        <button key={one.name} type="button" aria-pressed={who.value === one.name} onClick={() => become(one)}>
          {one.name} <small>{one.lang.toUpperCase()}</small>
        </button>
      ))}
    </div>
  </div>
)

await become(ROOMMATES[0])
render(<Bar />, document.getElementById('who')!)
render(<App />, document.getElementById('app')!)
