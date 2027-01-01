// What cleaning and trash have in common: doing it, looking at it, changing it.
import { useState } from 'preact/hooks'
import { lightest } from '../../shared/rules'
import type { Chore, ChoreKind, Completion, Unit } from '../../shared/types'
import { BINS, PLACES } from '../../shared/types'
import { ago, comingSunday, due, places, t } from '../i18n'
import { shrink } from '../photo'
import { act, explain, finish, house, me, person, residents } from '../state'
import { Button, Choice, Field, Form, Labels, Person, personOptions, Photo } from '../ui/bits'
import { Icon } from '../ui/icons'
import { closeSheet, openSheet } from '../ui/sheet'

export const whenDue = (chore: Chore) =>
  chore.due_date
    ? due(chore.due_date, house.value.today)
    : t(chore.kind === 'trash' ? 'chore.when_full' : 'chore.no_date')

export const isLate = (chore: Chore) => !!chore.due_date && chore.due_date < house.value.today

export const timeAgo = (moment: string) => ago(moment, house.value.today, house.value.house.time_zone)

/** The newest time it was really done, leaving out anything that was reopened. */
export const lastDone = (chore: Chore) => chore.history.find((done) => !done.reopened_by)

/** `brief`: one small button, for lists of things that can wait. Everything else is a tap on the chore away. */
export function DoneButtons({ chore, brief }: { chore: Chore; brief?: boolean }) {
  const [busy, setBusy] = useState(false)
  const mode = chore.kind === 'clean' ? house.value.house.photo_mode : 'off'
  const mine = !chore.assignee_id || chore.assignee_id === me.value.id
  const label = brief
    ? t('chore.done')
    : !mine
      ? t('chore.cover', { name: person(chore.assignee_id).name })
      : t(chore.kind === 'trash' ? 'chore.took_out' : mode === 'required' ? 'chore.done_photo' : 'chore.done')

  const withPhoto = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setBusy(true)
    try {
      await finish(chore.id, await shrink(file))
    } catch (error) {
      explain(error)
    }
    setBusy(false)
  }
  const camera = (look: string, content: preact.ComponentChildren, name?: string) => (
    <label class={`button ${look}${busy ? ' busy' : ''}`}>
      <input type="file" accept="image/*" capture="environment" disabled={busy} aria-label={name}
        onChange={(event) => withPhoto(event.currentTarget)} />
      {content}
    </label>
  )

  const look = mine && !brief ? 'main' : 'soft'
  return (
    <div class="row">
      {mode === 'required'
        ? camera(look, <><Icon name="camera" />{label}</>)
        : <Button look={look} onClick={() => finish(chore.id)}>{label}</Button>}
      {mode === 'optional' && !brief && camera('soft', <Icon name="camera" />, t('chore.done_photo'))}
    </div>
  )
}

function Done({ chore, done, latest }: { chore: Chore; done: Completion; latest: boolean }) {
  const mine = done.member_id === me.value.id
  const covered = done.assignee_id && done.assignee_id !== done.member_id
  return (
    <li>
      <div class="line">
        <Person who={person(done.member_id)} />
        <span class="muted">
          {covered && t('chore.for', { name: person(done.assignee_id).name }) + ', '}{timeAgo(done.done_at)}
        </span>
      </div>
      {done.photo_id && <Photo id={done.photo_id} alt={t('chore.see_photo', { what: places(chore.places) })} />}
      {done.reopened_by && <p class="note">{t('chore.reopened', { name: person(done.reopened_by).name })}</p>}
      {done.confirmed_by && <p class="note">{t('chore.confirmed', { name: person(done.confirmed_by).name })}</p>}
      {latest && !done.reopened_by && chore.turn === done.turn + 1 && (
        <div class="row">
          {!mine && !done.confirmed_by && (
            <Button onClick={() => act('POST', `/completions/${done.id}/confirm`)}><Icon name="check" />{t('chore.confirm')}</Button>
          )}
          <Button look="plain" onClick={() => act('POST', `/completions/${done.id}/reopen`)}>
            {t(mine ? 'chore.undo' : 'chore.reopen')}
          </Button>
        </div>
      )}
    </li>
  )
}

function ChoreDetails({ id }: { id: string }) {
  const chore = house.value.chores.find((c) => c.id === id)
  if (!chore) return null
  const others = chore.rotation.filter((other) => other !== chore.assignee_id)
  const mode = house.value.house.photo_mode
  return (
    <>
      <p class="line">
        {chore.assignee_id ? <Person who={person(chore.assignee_id)} /> : t('chore.nobody')}
        <span class={isLate(chore) ? 'late' : 'muted'}>{whenDue(chore)}</span>
      </p>
      {chore.notes && <p class="pre">{chore.notes}</p>}
      <DoneButtons chore={chore} />
      {chore.kind === 'clean' && mode !== 'off' && (
        <p class="note">{mode === 'required' && t('chore.photo_needed')} {t('chore.photo_kept')}</p>
      )}

      {chore.history.length > 0 && (
        <>
          <h3>{t('chore.history')}</h3>
          <ul class="list">
            {chore.history.map((done, i) => <Done key={done.id} chore={chore} done={done} latest={!i} />)}
          </ul>
        </>
      )}
      {others.length > 0 && (
        <>
          <h3>{t('chore.swap')}</h3>
          <div class="row">
            {others.map((other) => (
              <Button key={other} onClick={() => act('POST', `/chores/${id}/assign`, { member_id: other })}>
                <Person who={person(other)} />
              </Button>
            ))}
          </div>
          <p class="note">{t('chore.order')}: {chore.rotation.map((other) => person(other).name).join(' → ')}</p>
        </>
      )}
      <div class="row end">
        <Button look="plain" onClick={() => openChoreForm(chore.kind, chore)}>{t('do.edit')}</Button>
        <Button look="danger" careful onClick={async () => { if (await act('DELETE', '/chores/' + id)) closeSheet() }}>
          {t('do.delete')}
        </Button>
      </div>
    </>
  )
}

export const openChore = (chore: Chore) => openSheet(places(chore.places), <ChoreDetails id={chore.id} />)

function ChoreForm({ kind, old }: { kind: ChoreKind; old?: Chore }) {
  const everyoneHere = residents.value.map((m) => m.id)
  const [chosen, setChosen] = useState(old?.places ?? [])
  const [notes, setNotes] = useState(old?.notes ?? '')
  const [scheduled, setScheduled] = useState(old ? old.every_n !== null : kind === 'clean')
  const [everyN, setEveryN] = useState(String(old?.every_n ?? 1))
  const [unit, setUnit] = useState<Unit>(old?.every_unit ?? 'week')
  const [date, setDate] = useState(old?.due_date ?? comingSunday(house.value.today))
  const [everyone, setEveryone] = useState(old?.everyone ?? true)
  const [some, setSome] = useState(old?.rotation ?? everyoneHere)
  const rotation = everyone ? everyoneHere : some
  const [turn, setTurn] = useState(() =>
    old?.assignee_id ?? lightest(everyoneHere, house.value.chores.filter((c) => c.kind === kind).map((c) => c.assignee_id)))
  const starts = rotation.includes(turn) ? turn : rotation[0]

  const save = async () => {
    const saved = await act(old ? 'PATCH' : 'POST', '/chores' + (old ? '/' + old.id : ''), {
      kind, places: chosen, notes, everyone, rotation, assignee_id: starts,
      every_n: scheduled ? Number(everyN) : null, every_unit: unit, due_date: date,
    })
    if (saved) closeSheet()
  }
  const trash = kind === 'trash'
  return (
    <Form submit={t('do.save')} onSubmit={save}>
      <Labels
        legend={t(trash ? 'form.bins' : 'form.places')} own={t(trash ? 'form.own_bin' : 'form.own_place')}
        presets={trash ? BINS : PLACES} chosen={chosen} onChange={setChosen}
      />
      {!trash && (
        <Field long label={t('form.notes')} value={notes} onInput={setNotes} maxLength={500} placeholder={t('form.notes_example')} />
      )}
      <Choice
        legend={t('form.repeat')} chosen={[scheduled ? 'date' : 'needed']} onChange={([value]) => setScheduled(value === 'date')}
        options={[
          { value: 'date', label: t('form.on_date') },
          { value: 'needed', label: t(trash ? 'chore.when_full' : 'form.when_needed') },
        ]}
      />
      {scheduled && (
        <div class="split">
          <Field label={t('form.every')} type="number" min={1} max={52} required value={everyN} onInput={setEveryN} />
          <div class="field">
            <select aria-label={t('form.repeat')} value={unit} onChange={(event) => setUnit(event.currentTarget.value as Unit)}>
              {(['day', 'week', 'month'] as const).map((name) => <option key={name} value={name}>{t(`form.unit_${name}`)}</option>)}
            </select>
          </div>
          <Field label={t('form.first_date')} type="date" required value={date} onInput={setDate} />
        </div>
      )}
      <Choice
        legend={t('form.who')} chosen={[everyone ? 'all' : 'some']} onChange={([value]) => setEveryone(value === 'all')}
        options={[{ value: 'all', label: t('form.everyone') }, { value: 'some', label: t('form.some') }]}
      />
      {!everyone && (
        <Choice many legend={t('form.some')} options={personOptions(residents.value)} chosen={some} onChange={setSome} />
      )}
      {rotation.length > 1 && (
        <Choice
          legend={t('form.whose_turn')} options={personOptions(rotation.map(person))} chosen={[starts]}
          onChange={([value]) => setTurn(value)}
        />
      )}
    </Form>
  )
}

export const openChoreForm = (kind: ChoreKind, old?: Chore) =>
  openSheet(t(`${kind}.${old ? 'edit' : 'new'}`), <ChoreForm kind={kind} old={old} />)

/** The first visit: tap a few presets and the whole plan is there. */
export function QuickStart({ kind }: { kind: ChoreKind }) {
  const [chosen, setChosen] = useState<string[]>([])
  const trash = kind === 'trash'
  const create = async () => {
    for (const label of chosen) {
      const saved = await act('POST', '/chores', {
        kind, places: [label], notes: '', everyone: true,
        ...(trash ? { every_n: null } : { every_n: 1, every_unit: 'week', due_date: comingSunday(house.value.today) }),
      })
      if (!saved) return
    }
  }
  return (
    <section>
      <h2>{t(`${kind}.empty`)}</h2>
      <p>{t(`${kind}.empty_note`)}</p>
      <Labels
        legend={t(trash ? 'form.bins' : 'form.places')} own={t(trash ? 'form.own_bin' : 'form.own_place')}
        presets={trash ? BINS : PLACES} chosen={chosen} onChange={setChosen}
      />
      <Button look="main" disabled={!chosen.length} onClick={create}>
        {t(`${kind}.create`, { n: chosen.length })}
      </Button>
    </section>
  )
}

