import type { ComponentChildren } from 'preact'
import { t } from '../i18n'
import { go, house, me, offline } from '../state'
import { Magnet } from './bits'

/** The yellow field at the top of every screen, with the way to the house page. */
export const Header = ({ title, children }: { title: ComponentChildren; children?: ComponentChildren }) => (
  <header>
    <button type="button" class="housebutton" aria-label={`${house.value.house.name}: ${t('nav.house')}`} onClick={() => go('house')}>
      <span>{house.value.house.name}</span>
      <Magnet who={me.value} />
    </button>
    {offline.value && <p class="offline" role="status">{t('error.waiting')}</p>}
    <div class="headline">
      <h1>{title}</h1>
      {children}
    </div>
  </header>
)
