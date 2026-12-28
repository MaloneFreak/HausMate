import type { Chore, Label } from '../../shared/types'
import { places, t } from '../i18n'
import { house, person } from '../state'
import { Button, Magnet } from '../ui/bits'
import { Header } from '../ui/header'
import { Icon } from '../ui/icons'
import { DoneButtons, isLate, lastDone, openChore, openChoreForm, QuickStart, timeAgo, whenDue } from './chore'

// The bins look like the ones in the yard, in the colours used across Germany.
const BIN_LOOKS: Record<Label, { color: string; shape: 'bin' | 'sack' | 'dome' | 'crate' }> = {
  '@bin_rest': { color: '#5b5d61', shape: 'bin' },
  '@bin_paper': { color: '#2f73c9', shape: 'bin' },
  '@bin_packaging': { color: '#f2c200', shape: 'sack' },
  '@bin_bio': { color: '#8a5a34', shape: 'bin' },
  '@bin_glass': { color: '#2c8a57', shape: 'dome' },
  '@bin_bottles': { color: '#d9532c', shape: 'crate' },
}
const OTHER = { color: '#8d8a84', shape: 'bin' } as const

const SHAPES = {
  bin: (
    <>
      <path d="M22 34h76l-8 78H30z" />
      <path class="shade" d="M76 34h22l-8 78H72z" />
      <path class="light" d="M16 24q0-6 6-6h76q6 0 6 6v10H16z" />
      <path d="M46 18v-5h28v5" fill="none" stroke="currentColor" stroke-width="5" />
      <circle class="wheel" cx="34" cy="113" r="7" /><circle class="wheel" cx="86" cy="113" r="7" />
    </>
  ),
  sack: (
    <>
      <path d="M52 32c-22 8-36 30-36 54 0 22 12 32 44 32s44-10 44-32c0-24-14-46-36-54z" />
      <path class="shade" d="M68 32c22 8 36 30 36 54 0 22-12 32-44 32 20-6 28-18 28-36 0-20-8-38-20-50z" />
      <path class="light" d="M46 12q14 8 28 0l-6 20H52z" />
    </>
  ),
  dome: (
    <>
      <path d="M18 116V66a42 42 0 0 1 84 0v50z" />
      <path class="shade" d="M80 116V30a42 42 0 0 1 22 36v50z" />
      <circle class="hole" cx="60" cy="50" r="11" />
      <path class="light" d="M18 78h84v6H18z" />
    </>
  ),
  crate: (
    <>
      <path class="glass" d="M30 58V34l4-6V14h10v14l4 6v24zM51 58V34l4-6V14h10v14l4 6v24zM72 58V34l4-6V14h10v14l4 6v24z" />
      <path d="M14 54h92v62H14z" />
      <path class="shade" d="M84 54h22v62H84z" />
      <path class="light" d="M14 54h92v9H14z" />
      <path class="hole" d="M46 72h28v9H46z" />
    </>
  ),
}

function Bin({ chore }: { chore: Chore }) {
  const { color, shape } = BIN_LOOKS[chore.places[0]] ?? OTHER
  return (
    <span class="bin" style={{ color }}>
      <svg viewBox="0 0 120 122" aria-hidden="true">{SHAPES[shape]}</svg>
      {chore.assignee_id && <Magnet who={person(chore.assignee_id)} large />}
    </span>
  )
}

export function Trash() {
  const bins = house.value.chores.filter((chore) => chore.kind === 'trash')
  return (
    <>
      <Header title={t('trash.title')}>
        {bins.length > 0 && (
          <Button look="main" label={t('trash.new')} onClick={() => openChoreForm('trash')}><Icon name="plus" />{t('do.add')}</Button>
        )}
      </Header>
      <main>
        {!bins.length && <QuickStart kind="trash" />}
        <ul class="bins">
          {bins.map((chore) => {
            const last = lastDone(chore)
            return (
              <li key={chore.id}>
                <button type="button" class="binbutton" onClick={() => openChore(chore)}>
                  <Bin chore={chore} />
                  <strong>{places(chore.places)}</strong>
                </button>
                <p>
                  {t('chore.next')}: <b>{chore.assignee_id ? person(chore.assignee_id).name : t('chore.nobody')}</b>
                  {chore.due_date && <>, <span class={isLate(chore) ? 'late' : ''}>{whenDue(chore)}</span></>}
                </p>
                <p class="muted">
                  {last ? `${t('chore.last')}: ${person(last.member_id).name}, ${timeAgo(last.done_at)}` : t('chore.never')}
                </p>
                <DoneButtons chore={chore} />
              </li>
            )
          })}
        </ul>
      </main>
    </>
  )
}
