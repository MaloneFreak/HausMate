import { daysBetween } from '../../shared/dates'
import type { Chore } from '../../shared/types'
import { places, t } from '../i18n'
import { house, person } from '../state'
import { Button, Magnet, Section } from '../ui/bits'
import { Icon } from '../ui/icons'
import { Header } from '../ui/header'
import { isLate, openChore, openChoreForm, QuickStart, whenDue } from './chore'

export const ChoreRow = ({ chore }: { chore: Chore }) => (
  <li>
    <button type="button" class="entry" onClick={() => openChore(chore)}>
      <Magnet who={person(chore.assignee_id)} large />
      <span class="grow stacked">
        <strong>{places(chore.places)}</strong>
        <span class="muted">{chore.assignee_id ? person(chore.assignee_id).name : t('chore.nobody')}</span>
      </span>
      <span class={isLate(chore) ? 'late' : 'muted'}>{whenDue(chore)}</span>
    </button>
  </li>
)

export function Clean() {
  const { chores, today } = house.value
  const cleaning = chores.filter((chore) => chore.kind === 'clean')
  const soon = (chore: Chore) => !!chore.due_date && daysBetween(today, chore.due_date) < 7
  const groups = [
    { title: t('clean.late'), chores: cleaning.filter(isLate) },
    { title: t('clean.week'), chores: cleaning.filter((chore) => soon(chore) && !isLate(chore)) },
    { title: t('clean.later'), chores: cleaning.filter((chore) => chore.due_date && !soon(chore)) },
    { title: t('chore.no_date'), chores: cleaning.filter((chore) => !chore.due_date) },
  ].filter((group) => group.chores.length)

  return (
    <>
      <Header title={t('clean.title')}>
        {cleaning.length > 0 && (
          <Button look="main" label={t('clean.new')} onClick={() => openChoreForm('clean')}><Icon name="plus" />{t('do.add')}</Button>
        )}
      </Header>
      <main>
        {!cleaning.length && <QuickStart kind="clean" />}
        {groups.map((group) => (
          <Section key={group.title} title={group.title}>
            <ul class="list">{group.chores.map((chore) => <ChoreRow key={chore.id} chore={chore} />)}</ul>
          </Section>
        ))}
      </main>
    </>
  )
}
