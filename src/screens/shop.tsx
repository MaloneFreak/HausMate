import { signal } from '@preact/signals'
import { useState } from 'preact/hooks'
import { settleUp, splitEvenly } from '../../shared/rules'
import type { Expense, Item, Settlement } from '../../shared/types'
import { PRODUCTS } from '../../shared/types'
import { call } from '../api'
import { day, money, named, plainPrice, t } from '../i18n'
import { parsePrice } from '../price'
import { act, explain, house, me, person, residents, say } from '../state'
import { Button, Choice, Field, Form, Labels, Magnet, Person, personOptions, Section } from '../ui/bits'
import { Header } from '../ui/header'
import { Icon } from '../ui/icons'
import { closeSheet, openSheet } from '../ui/sheet'
import { timeAgo } from './chore'

export const cash = (cents: number) => money(cents, house.value.house.currency)

export const balanceLine = () => {
  const { balance } = me.value
  if (!balance) return t('shop.even')
  return t(balance > 0 ? 'shop.owed' : 'shop.owe', { amount: cash(Math.abs(balance)) })
}

// --- The list ---------------------------------------------------------------------

function AddItems() {
  const missing = house.value.items.filter((item) => item.needed).map((item) => item.name)
  const [chosen, setChosen] = useState<string[]>([])
  return (
    <Form submit={t('do.add')} onSubmit={async () => {
      for (const name of chosen) if (!(await act('POST', '/items', { name }))) return
      closeSheet()
    }}>
      <Labels
        legend={t('shop.add')} own={t('form.own_item')}
        presets={PRODUCTS.filter((name) => !missing.includes(name))} chosen={chosen} onChange={setChosen}
      />
    </Form>
  )
}

function CostForm({ item }: { item?: Item }) {
  const [title, setTitle] = useState('')
  const [price, setPrice] = useState('')
  const [paidBy, setPaidBy] = useState(me.value.id)
  const [among, setAmong] = useState(residents.value.map((m) => m.id))
  const [date, setDate] = useState(house.value.today)
  const cents = parsePrice(price)

  const save = async () => {
    if (!cents) return say(t('error.price', { example: plainPrice(349) }))
    const cost = { cents, paid_by: paidBy, among, spent_on: date }
    const saved = item
      ? await act('POST', `/items/${item.id}/buy`, cost)
      : await act('POST', '/expenses', { ...cost, title })
    if (saved) closeSheet()
  }
  return (
    <Form submit={t('do.save')} onSubmit={save}>
      {!item && (
        <Field label={t('shop.what')} value={title} onInput={setTitle} required maxLength={60} placeholder={t('shop.what_example')} />
      )}
      <div class="split">
        <Field
          label={`${t('shop.price')} (${house.value.house.currency})`} value={price} onInput={setPrice} required
          inputMode="decimal" autoComplete="off" placeholder={plainPrice(349)}
        />
        <Field label={t('shop.date')} type="date" value={date} onInput={setDate} required />
      </div>
      <Choice legend={t('shop.who_paid')} options={personOptions(residents.value)} chosen={[paidBy]} onChange={([id]) => setPaidBy(id)} />
      <Choice many legend={t('shop.split')} options={personOptions(residents.value)} chosen={among} onChange={setAmong} />
      {cents && among.length > 0 && (
        <p class="note">{t('shop.each', { amount: cash(splitEvenly(cents, among).at(-1)!.cents) })}</p>
      )}
    </Form>
  )
}

const openBuy = (item: Item) => openSheet(named(item.name), <CostForm item={item} />)

function ItemDetails({ item }: { item: Item }) {
  const change = async (method: string, path: string, body?: object) => {
    if (await act(method, `/items/${item.id}${path}`, body)) closeSheet()
  }
  return (
    <div class="row">
      {item.needed
        ? <Button onClick={() => change('POST', '/needed', { needed: false })}>{t('shop.not_needed')}</Button>
        : <Button look="main" onClick={() => change('POST', '/needed', { needed: true })}>{t('shop.running_out')}</Button>}
      <Button look={item.needed ? 'main' : 'soft'} onClick={() => openBuy(item)}>{t('shop.bought')}</Button>
      <Button look="danger" careful onClick={() => change('DELETE', '')}>{t('shop.forget')}</Button>
    </div>
  )
}

const openItem = (item: Item) => openSheet(named(item.name), <ItemDetails item={item} />)

function ShoppingList() {
  const { items } = house.value
  const needed = items.filter((item) => item.needed)
  const stocked = items.filter((item) => !item.needed)
  return (
    <>
      <Section title={t('shop.to_buy')} action={
        <Button onClick={() => openSheet(t('shop.add'), <AddItems />)}><Icon name="plus" />{t('do.add')}</Button>
      }>
        {!needed.length && <p class="muted">{t('shop.nothing')}</p>}
        <ul class="list">
          {needed.map((item) => (
            <li class="line" key={item.id}>
              <button type="button" class="entry" onClick={() => openItem(item)}><strong>{named(item.name)}</strong></button>
              <Button look="main" onClick={() => openBuy(item)}>{t('shop.bought')}</Button>
            </li>
          ))}
        </ul>
      </Section>
      {stocked.length > 0 && (
        <Section title={t('shop.at_home')}>
          <p class="note">{t('shop.at_home_note')}</p>
          <div class="chips">
            {stocked.map((item) => <Button key={item.id} onClick={() => openItem(item)}>{named(item.name)}</Button>)}
          </div>
        </Section>
      )}
    </>
  )
}

// --- Money ------------------------------------------------------------------------

function SettleUp() {
  const transfers = settleUp(house.value.members)
  if (!transfers.length) return null
  return (
    <Section title={t('shop.settle')}>
      <ul class="list">
        {transfers.map(({ from, to, cents }) => {
          const [payer, receiver] = [person(from), person(to)]
          const involved = me.value.is_admin || from === me.value.id || to === me.value.id
          return (
            <li class="line" key={from + to}>
              <span class="pair"><Magnet who={payer} /><Magnet who={receiver} /></span>
              <span class="grow">
                {t('shop.pays', { from: payer.name, to: receiver.name })} <strong>{cash(cents)}</strong>
                {[payer, receiver].filter((who) => !who.active).map((who) => (
                  <span class="muted" key={who.id}> ({who.name}: {t('shop.moved_out')})</span>
                ))}
              </span>
              {involved && (
                <Button careful onClick={() => act('POST', '/settlements', { from_id: from, to_id: to, cents })}>{t('shop.paid')}</Button>
              )}
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

/** Pages loaded with "show older". They belong to one version of the house. */
const older = signal<{ version: number; expenses: Expense[]; end: boolean }>({ version: 0, expenses: [], end: false })
const PAGE = 50

function CostDetails({ expense }: { expense: Expense }) {
  const mayDelete = me.value.is_admin || [expense.paid_by, expense.created_by].includes(me.value.id)
  return (
    <>
      <p class="line"><Person who={person(expense.paid_by)} /><strong>{cash(expense.cents)}</strong></p>
      <p class="muted">{day(expense.spent_on, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <h3>{t('shop.split')}</h3>
      <ul class="list">
        {expense.shares.map((share) => (
          <li class="line" key={share.member_id}><Person who={person(share.member_id)} /><span>{cash(share.cents)}</span></li>
        ))}
      </ul>
      {mayDelete && (
        <div class="row end">
          <Button look="danger" careful onClick={async () => { if (await act('DELETE', '/expenses/' + expense.id)) closeSheet() }}>
            {t('do.delete')}
          </Button>
        </div>
      )}
    </>
  )
}

function CostRow({ expense }: { expense: Expense }) {
  const share = expense.shares.find((s) => s.member_id === me.value.id)
  return (
    <li>
      <button type="button" class="entry" onClick={() => openSheet(named(expense.title), <CostDetails expense={expense} />)}>
        <Magnet who={person(expense.paid_by)} />
        <span class="grow stacked">
          <strong>{named(expense.title)}</strong>
          <span class="muted">{day(expense.spent_on, { day: 'numeric', month: 'short' })}, {share ? t('shop.your_share', { amount: cash(share.cents) }) : t('shop.not_yours')}</span>
        </span>
        <span>{cash(expense.cents)}</span>
      </button>
    </li>
  )
}

const SettledRow = ({ paid }: { paid: Settlement }) => (
  <li class="line">
    <Icon name="check" />
    <span class="grow stacked">
      {t('shop.gave', { from: person(paid.from_id).name, to: person(paid.to_id).name, amount: cash(paid.cents) })}
      <span class="muted">{timeAgo(paid.created_at)}</span>
    </span>
    {(me.value.is_admin || paid.created_by === me.value.id) && (
      <Button look="plain" careful onClick={() => act('DELETE', '/settlements/' + paid.id)}>{t('chore.undo')}</Button>
    )}
  </li>
)

function Costs() {
  const { expenses, settlements, house: { version } } = house.value
  const extra = older.value.version === version ? older.value : { version, expenses: [], end: false }
  const all = [...expenses, ...extra.expenses]
  const oldest = all.at(-1)?.created_at ?? ''
  const more = !extra.end && all.length >= PAGE
  const rows = [
    ...all.map((expense) => ({ at: expense.created_at, row: <CostRow key={expense.id} expense={expense} /> })),
    ...settlements
      .filter((paid) => !more || paid.created_at > oldest)
      .map((paid) => ({ at: paid.created_at, row: <SettledRow key={paid.id} paid={paid} /> })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1))

  const loadMore = async () => {
    try {
      const page = await call<Expense[]>('GET', '/expenses?before=' + encodeURIComponent(oldest))
      older.value = { version, expenses: [...extra.expenses, ...page], end: page.length < PAGE }
    } catch (error) {
      explain(error)
    }
  }
  return (
    <Section title={t('shop.costs')} action={
      <Button onClick={() => openSheet(t('shop.new_cost'), <CostForm />)}><Icon name="plus" />{t('do.add')}</Button>
    }>
      {!rows.length && <p class="muted">{t('shop.no_costs')}</p>}
      <ul class="list">{rows.map(({ row }) => row)}</ul>
      {more && <Button onClick={loadMore}>{t('shop.older')}</Button>}
    </Section>
  )
}

export const Shop = () => (
  <>
    <Header title={t('shop.title')}><p class="lead">{balanceLine()}</p></Header>
    <main>
      <ShoppingList />
      <SettleUp />
      <Costs />
    </main>
  </>
)
