import { useState } from 'preact/hooks'
import { addDays } from '../../shared/dates'
import type { Party } from '../../shared/types'
import { clock, day, t } from '../i18n'
import { act, house, me, person, residents } from '../state'
import { Button, Field, Form, Magnet } from '../ui/bits'
import { Header } from '../ui/header'
import { Icon } from '../ui/icons'
import { closeSheet, openSheet } from '../ui/sheet'

export const needsMyVote = (party: Party) =>
  party.host_id !== me.value.id
  && party.status !== 'cancelled'
  && !party.votes.some((vote) => vote.member_id === me.value.id)

function PartyForm({ old }: { old?: Party }) {
  const [title, setTitle] = useState(old?.title ?? '')
  const [date, setDate] = useState(old?.starts_at.slice(0, 10) ?? addDays(house.value.today, 7))
  const [from, setFrom] = useState(old?.starts_at.slice(11) ?? '20:00')
  const [to, setTo] = useState(old?.ends_at.slice(11) ?? '02:00')
  const [guests, setGuests] = useState(String(old?.guests ?? 10))
  const [note, setNote] = useState(old?.note ?? '')

  const save = async () => {
    // "20:00 to 02:00" ends the next morning.
    const end = to > from ? date : addDays(date, 1)
    const saved = await act(old ? 'PATCH' : 'POST', '/parties' + (old ? '/' + old.id : ''), {
      title, note, guests: Number(guests), starts_at: `${date}T${from}`, ends_at: `${end}T${to}`,
    })
    if (saved) closeSheet()
  }
  return (
    <Form submit={t('party.ask')} onSubmit={save}>
      <Field label={t('party.name')} value={title} onInput={setTitle} required maxLength={60} placeholder={t('party.name_example')} />
      <div class="split">
        <Field label={t('shop.date')} type="date" value={date} onInput={setDate} min={house.value.today} required />
        <Field label={t('party.guests')} type="number" min={0} max={500} value={guests} onInput={setGuests} required />
      </div>
      <div class="split">
        <Field label={t('party.starts')} type="time" value={from} onInput={setFrom} required />
        <Field label={t('party.ends')} type="time" value={to} onInput={setTo} required />
      </div>
      <Field long label={t('party.note')} value={note} onInput={setNote} maxLength={500} placeholder={t('party.note_example')} />
      <p class="note">
        {t(house.value.house.party_rule === 'everyone' ? 'party.rule_everyone' : 'party.rule_majority')} {old && t('party.edit_note')}
      </p>
    </Form>
  )
}

const openPartyForm = (old?: Party) => openSheet(t(old ? 'party.edit' : 'party.new'), <PartyForm old={old} />)

function Vote({ party }: { party: Party }) {
  const mine = party.votes.find((vote) => vote.member_id === me.value.id)
  const [comment, setComment] = useState(mine?.comment ?? '')
  const vote = (approve: boolean) => act('POST', `/parties/${party.id}/vote`, { approve, comment })
  return (
    <div class="vote">
      <Field label={t('party.why')} value={comment} onInput={setComment} maxLength={200} />
      <div class="row">
        <Button look={mine?.approve ? 'main' : 'soft'} onClick={() => vote(true)}><Icon name="check" />{t('party.yes')}</Button>
        <Button look={mine && !mine.approve ? 'main' : 'soft'} onClick={() => vote(false)}><Icon name="cross" />{t('party.no')}</Button>
      </div>
    </div>
  )
}

export function PartyCard({ party }: { party: Party }) {
  const host = person(party.host_id)
  const hosting = party.host_id === me.value.id
  const open = party.status !== 'cancelled'
  const date = party.starts_at.slice(0, 10)
  return (
    <article class={'party ' + party.status}>
      <div class="ticket">
        <p class="date">
          <span>{day(date, { weekday: 'short' })}</span>
          <strong>{day(date, { day: 'numeric' })}</strong>
          <span>{day(date, { month: 'short' })}</span>
        </p>
        <div class="grow">
          <h3>{party.title}</h3>
          <p>{clock(party.starts_at)} – {clock(party.ends_at)}, {t('party.guest_count', { n: party.guests })}</p>
          <p class="muted">{t('party.by', { name: host.name })}</p>
          <p class="status">{t(`party.${party.status}`)}</p>
        </div>
      </div>
      {party.note && <p class="pre">{party.note}</p>}
      {open && (
        <ul class="votes">
          {residents.value.filter((who) => who.id !== party.host_id).map((who) => {
            const vote = party.votes.find((v) => v.member_id === who.id)
            return (
              <li key={who.id} class={vote ? (vote.approve ? 'yes' : 'no') : ''}>
                <Magnet who={who} />
                <span class="grow">
                  {who.name}{' '}
                  <span class="muted">{vote ? vote.comment || t(vote.approve ? 'party.yes' : 'party.no') : t('party.no_answer')}</span>
                </span>
                {vote && <Icon name={vote.approve ? 'check' : 'cross'} />}
              </li>
            )
          })}
        </ul>
      )}
      {open && !hosting && <Vote party={party} />}
      {open && hosting && (
        <div class="row end">
          <Button look="plain" onClick={() => openPartyForm(party)}>{t('do.edit')}</Button>
          <Button look="danger" careful onClick={() => act('POST', `/parties/${party.id}/cancel`)}>{t('party.cancel')}</Button>
        </div>
      )}
    </article>
  )
}

export function Parties() {
  const { parties } = house.value
  return (
    <>
      <Header title={t('party.title')}>
        <Button look="main" onClick={() => openPartyForm()}><Icon name="plus" />{t('party.new')}</Button>
      </Header>
      <main>
        {!parties.length && <section><h2>{t('party.none')}</h2><p>{t('party.none_note')}</p></section>}
        {parties.map((party) => <PartyCard key={party.id} party={party} />)}
      </main>
    </>
  )
}
