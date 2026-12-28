import { useEffect } from 'preact/hooks'
import { t } from './i18n'
import { Clean } from './screens/clean'
import { Door } from './screens/door'
import { Home } from './screens/home'
import { HousePage } from './screens/house'
import { Parties, needsMyVote } from './screens/party'
import { Shop } from './screens/shop'
import { Trash } from './screens/trash'
import { go, house, offline, refresh, screen, state, TABS } from './state'
import { Button } from './ui/bits'
import { Icon } from './ui/icons'
import { Sheet, sheetIsOpen } from './ui/sheet'
import { Toasts } from './ui/toasts'

const REFRESH_MS = 45_000
const screens = { home: Home, clean: Clean, trash: Trash, shop: Shop, party: Parties, house: HousePage }

const Tabs = () => (
  <nav>
    {TABS.map((name) => (
      <button key={name} type="button" aria-current={screen.value === name ? 'page' : undefined} onClick={() => go(name)}>
        <Icon name={name} />
        <span>{t(`nav.${name}`)}</span>
        {name === 'party' && house.value.parties.some(needsMyVote) && <span class="dot" />}
      </button>
    ))}
  </nav>
)

export function App() {
  useEffect(() => {
    void refresh()
    // Other people change things too. Asking costs one tiny request, and only while someone is looking.
    const look = () => { if (document.visibilityState === 'visible' && state.value) void refresh() }
    const timer = setInterval(look, REFRESH_MS)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])

  if (state.value === undefined) {
    return offline.value
      ? <div class="waiting"><p>{t('error.waiting')}</p><Button onClick={refresh}>↻</Button></div>
      : <div class="waiting" />
  }
  const Screen = screens[screen.value]
  return (
    <>
      {state.value ? <div class="app"><Tabs /><div class="screen"><Screen /></div></div> : <Door />}
      <Sheet />
      {!sheetIsOpen.value && <Toasts />}
    </>
  )
}
