import type { ComponentChildren } from 'preact'
import type { Chore, HouseEvent, Party } from '../../shared/types'
import type { MessageKey } from '../i18n/en'
import { clock, day, list, named, places, t } from '../i18n'
import { act, go, house, me, person, residents, say } from '../state'
import { todo } from '../todo'
import { Button, Magnet, Section } from '../ui/bits'
import { Header } from '../ui/header'
import { Icon, type IconName } from '../ui/icons'
import { DoneButtons, isLate, openChore, timeAgo, whenDue } from './chore'
import { ChoreRow } from './clean'
import { cash } from './shop'

const chorePicture = (chore: Chore) => (chore.kind === 'trash' ? 'trash' : 'clean')
const choreVerb = (chore: Chore) => t(chore.kind === 'trash' ? 'home.take_out' : 'home.clean')

// --- What you have to do now ------------------------------------------------------

/** What to do, what with, until when, and the button that says it is done. */
const Task = ({ icon, verb, when, late, title, onOpen, children }: {
  icon: IconName
  verb: string
  when?: string
  late?: boolean
  title: string
  onOpen: () => void
  children: ComponentChildren
}) => (
  <li class="task">
    <span class="badge"><Icon name={icon} /></span>
    <div class="grow">
      <button type="button" class="big" onClick={onOpen}>
        <small class="line"><span>{verb}</span>{when && <span class={late ? 'late' : ''}>{when}</span>}</small>
        {title}
      </button>
      {children}
    </div>
  </li>
)

const ChoreTask = ({ chore }: { chore: Chore }) => (
  <Task
    icon={chorePicture(chore)} verb={choreVerb(chore)} when={whenDue(chore)} late={isLate(chore)}
    title={places(chore.places)} onOpen={() => openChore(chore)}
  >
    {chore.notes && <p class="pre brief">{chore.notes}</p>}
    <DoneButtons chore={chore} />
  </Task>
)

function VoteTask({ party }: { party: Party }) {
  const vote = async (approve: boolean) => {
    if (!(await act('POST', `/parties/${party.id}/vote`, { approve, comment: '' }))) return
    say(t('home.answered'), { label: t('do.edit'), run: () => go('party') })
  }
  const date = day(party.starts_at.slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <Task icon="party" verb={t('home.answer')} title={party.title} onOpen={() => go('party')}>
      <p>
        {date}, {clock(party.starts_at)} – {clock(party.ends_at)}<br />
        {t('party.guest_count', { n: party.guests })}, {t('party.by', { name: person(party.host_id).name })}
      </p>
      {party.note && <p class="pre brief">{party.note}</p>}
      <div class="row">
        <Button look="main" onClick={() => vote(true)}><Icon name="check" />{t('party.yes')}</Button>
        <Button onClick={() => vote(false)}><Icon name="cross" />{t('party.no')}</Button>
      </div>
    </Task>
  )
}

// --- What can wait, and what waits for others ---------------------------------------

const Row = ({ picture, title, note, onOpen, children }: {
  picture: IconName | ComponentChildren
  title: string
  note: string
  onOpen: () => void
  children?: ComponentChildren
}) => (
  <li class="line">
    <button type="button" class="entry" onClick={onOpen}>
      {typeof picture === 'string' ? <span class="badge"><Icon name={picture as IconName} /></span> : picture}
      <span class="grow stacked"><strong>{title}</strong><span class="muted">{note}</span></span>
    </button>
    {children}
  </li>
)

function DebtRow({ to, cents }: { to: string; cents: number }) {
  const mine = me.value.id
  const pay = async () => {
    if (!(await act('POST', '/settlements', { from_id: mine, to_id: to, cents }))) return
    const paid = house.value.settlements.find((s) => s.from_id === mine && s.to_id === to && s.cents === cents)
    say(t('shop.gave', { from: me.value.name, to: person(to).name, amount: cash(cents) }), paid && {
      label: t('chore.undo'),
      run: () => act('DELETE', '/settlements/' + paid.id),
    })
  }
  return (
    <Row picture="money" title={t('home.pay', { name: person(to).name, amount: cash(cents) })} note={t('shop.costs')} onOpen={() => go('shop')}>
      <Button onClick={pay}>{t('shop.paid')}</Button>
    </Row>
  )
}

const unanswered = (party: Party) =>
  residents.value.filter((who) => who.id !== party.host_id && !party.votes.some((vote) => vote.member_id === who.id))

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
  const { chores, votes, whenNeeded, debts, later, others, undecided, owedToMe, toBuy } = todo(house.value)
  const now = chores.length + votes.length
  const canWait = whenNeeded.length + debts.length + later.length
  const open = others.length + undecided.length + owedToMe.length + toBuy.length

  // An empty house starts with the setup. After that, the headline is always about what you have to do.
  const empty = !now && !house.value.chores.length
  const settingUp = setupSteps().some((step) => !step.done)
  const headline = now ? t('home.todo', { n: now }) : t(empty ? 'home.setup' : canWait ? 'home.nothing_urgent' : 'home.all_clear')

  return (
    <>
      <Header title={headline}>
        {now > 0 && (
          <ul class="now">
            {chores.map((chore) => <ChoreTask key={chore.id} chore={chore} />)}
            {votes.map((party) => <VoteTask key={party.id} party={party} />)}
          </ul>
        )}
      </Header>
      <main>
        {empty && <Setup />}
        {canWait > 0 && (
          <Section title={t('home.no_rush')}>
            <ul class="list">
              {whenNeeded.map((chore) => (
                <Row
                  key={chore.id} picture={chorePicture(chore)} title={places(chore.places)}
                  note={t(chore.kind === 'trash' ? 'home.take_out_when_full' : 'home.clean_when_needed')} onOpen={() => openChore(chore)}
                >
                  <DoneButtons chore={chore} brief />
                </Row>
              ))}
              {debts.map(({ to, cents }) => <DebtRow key={to} to={to} cents={cents} />)}
              {later.map((chore) => (
                <Row key={chore.id} picture={chorePicture(chore)} title={places(chore.places)} note={choreVerb(chore)} onOpen={() => openChore(chore)}>
                  <span class="muted">{whenDue(chore)}</span>
                </Row>
              ))}
            </ul>
          </Section>
        )}
        {settingUp && !empty && <Section title={t('home.setup')}><Setup /></Section>}
        {open > 0 && (
          <Section title={t('home.others')}>
            <ul class="list">
              {others.map((chore) => <ChoreRow key={chore.id} chore={chore} />)}
              {undecided.map((party) => (
                <Row
                  key={party.id} picture="party" title={party.title} onOpen={() => go('party')}
                  note={t('home.missing', { who: list(unanswered(party).map((who) => who.name)) })}
                />
              ))}
              {owedToMe.map(({ from, cents }) => (
                <Row
                  key={from} picture={<Magnet who={person(from)} large />} note={t('shop.costs')} onOpen={() => go('shop')}
                  title={t('home.owes_you', { name: person(from).name, amount: cash(cents) })}
                />
              ))}
              {toBuy.length > 0 && (
                <Row
                  picture="shop" title={t('home.to_buy', { n: toBuy.length })} onOpen={() => go('shop')}
                  note={list(toBuy.map((item) => named(item.name)))}
                />
              )}
            </ul>
          </Section>
        )}
        {house.value.events.length > 0 && (
          <Section title={t('home.recent')}>
            <ul class="list small">{house.value.events.slice(0, 5).map((event) => <Event key={event.id} event={event} />)}</ul>
          </Section>
        )}
      </main>
    </>
  )
}
