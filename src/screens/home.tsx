import type { ComponentChildren } from 'preact'
import { daysBetween } from '../../shared/dates'
import type { Chore, HouseEvent } from '../../shared/types'
import type { MessageKey } from '../i18n/en'
import { places, t } from '../i18n'
import { go, house, me, person, residents } from '../state'
import { Button, Magnet, Section } from '../ui/bits'
import { Header } from '../ui/header'
import { Icon } from '../ui/icons'
import { DoneButtons, isLate, openChore, timeAgo, whenDue } from './chore'
import { ChoreRow } from './clean'
import { needsMyVote, PartyCard } from './party'
import { balanceLine, cash } from './shop'

/** Late or due within two days counts as "now". Everything else can wait. */
const isNow = (chore: Chore) => !!chore.due_date && daysBetween(house.value.today, chore.due_date) <= 2

function Event({ event }: { event: HouseEvent }) {
  const { what, member_id, cents, trash } = event.data
  const base = event.type === 'chore_done' ? (trash ? 'trash_done' : 'chore_done') : event.type
  const key = event.type === 'chore_done' && member_id ? `${base}_for` : base
  return (
    <li class="line">
      <Magnet who={person(event.type === 'left' ? member_id : event.actor_id)} />
      <span class="grow">
        {t(`event.${key}` as MessageKey, {
          who: person(event.actor_id).name,
          whom: person(member_id).name,
          what: what ? places(what) : '',
          amount: cents ? cash(cents) : '',
        })}
      </span>
      <span class="muted">{timeAgo(event.created_at)}</span>
    </li>
  )
}

const setupSteps = () => {
  const { chores } = house.value
  return [
    { done: residents.value.length > 1, label: t('home.setup_invite'), to: 'house' },
    { done: chores.some((c) => c.kind === 'clean'), label: t('home.setup_clean'), to: 'clean' },
    { done: chores.some((c) => c.kind === 'trash'), label: t('home.setup_trash'), to: 'trash' },
  ] as const
}

const Setup = () => (
  <ul class="list">
    {setupSteps().map((step) => (
      <li key={step.to}>
        <button type="button" class={'entry' + (step.done ? ' ticked' : '')} onClick={() => go(step.to)}>
          <span class="tick">{step.done && <Icon name="check" />}</span>
          <span class="grow">{step.label}</span>
          <Icon name="more" />
        </button>
      </li>
    ))}
  </ul>
)

export function Home() {
  const { chores, parties, items, events } = house.value
  const mine = chores.filter((chore) => chore.assignee_id === me.value.id)
  const now = mine.filter(isNow)
  const later = mine.find((chore) => chore.due_date && !isNow(chore))
  const bins = mine.filter((chore) => chore.kind === 'trash' && !chore.due_date)
  const votes = parties.filter(needsMyVote)
  const toBuy = items.filter((item) => item.needed).length
  const week = chores.filter((chore) => chore.kind === 'clean' && chore.due_date && daysBetween(house.value.today, chore.due_date) < 7)

  // The most pressing thing is the headline. What is not the headline gets its own section below.
  const settingUp = setupSteps().some((step) => !step.done)
  const headline = now.length ? 'home.your_turn' : votes.length ? 'home.vote' : settingUp ? 'home.setup' : 'home.all_clear'
  const below = (key: MessageKey, content: ComponentChildren) =>
    headline === key ? content : <Section title={t(key)}>{content}</Section>

  return (
    <>
      <Header title={t(headline)}>
        {headline === 'home.all_clear' && later && (
          <p class="lead">{t('home.all_clear_note', { what: places(later.places), when: whenDue(later) })}</p>
        )}
        {now.length > 0 && (
          <ul class="now">
            {now.map((chore) => (
              <li key={chore.id}>
                <button type="button" class="big" onClick={() => openChore(chore)}>
                  {places(chore.places)} <small class={isLate(chore) ? 'late' : ''}>{whenDue(chore)}</small>
                </button>
                <DoneButtons chore={chore} />
              </li>
            ))}
          </ul>
        )}
      </Header>
      <main>
        {votes.length > 0 && below('home.vote', votes.map((party) => <PartyCard key={party.id} party={party} />))}
        {settingUp && below('home.setup', <Setup />)}
        <div class="links">
          <button type="button" class="entry" onClick={() => go('shop')}>
            <Icon name="shop" />
            <span class="grow stacked"><strong>{balanceLine()}</strong>{toBuy > 0 && <span class="muted">{t('home.to_buy', { n: toBuy })}</span>}</span>
            <Icon name="more" />
          </button>
          {bins.length > 0 && (
            <button type="button" class="entry" onClick={() => go('trash')}>
              <Icon name="trash" />
              <span class="grow stacked"><strong>{t('home.next_bins')}</strong><span class="muted">{places(bins.flatMap((bin) => bin.places))}</span></span>
              <Icon name="more" />
            </button>
          )}
        </div>
        {week.length > 0 && (
          <Section title={t('home.this_week')} action={<Button look="plain" onClick={() => go('clean')} label={t('clean.title')}><Icon name="more" /></Button>}>
            <ul class="list">{week.map((chore) => <ChoreRow key={chore.id} chore={chore} />)}</ul>
          </Section>
        )}
        {events.length > 0 && (
          <Section title={t('home.recent')}>
            <ul class="list small">{events.slice(0, 8).map((event) => <Event key={event.id} event={event} />)}</ul>
          </Section>
        )}
      </main>
    </>
  )
}
