import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { call, Refused } from '../api'
import { lang, t } from '../i18n'
import { act, explain, forgetInvite, go, invite } from '../state'
import { Button, Field, Form } from '../ui/bits'
import { LanguageChoice } from './house'

/** Accepts the whole link as well as the bare code. */
const codeFrom = (text: string) => text.trim().split('/').filter(Boolean).at(-1) ?? ''

const Shell = ({ title, children }: { title: string; children: ComponentChildren }) => (
  <div class="door">
    <header>
      <p class="brand">HausMate</p>
      <h1>{title}</h1>
    </header>
    <main>{children}<LanguageChoice /></main>
  </div>
)

const NameField = ({ value, onInput }: { value: string; onInput: (value: string) => void }) => (
  <Field label={t('door.your_name')} value={value} onInput={onInput} required maxLength={30} autoComplete="given-name" />
)

function Join({ code }: { code: string }) {
  const [house, setHouse] = useState('')
  const [broken, setBroken] = useState(false)
  const [name, setName] = useState('')
  useEffect(() => {
    call<{ house_name: string }>('GET', '/invite/' + encodeURIComponent(code)).then(
      (answer) => setHouse(answer.house_name),
      (error) => (error instanceof Refused && error.code === 'not_found' ? setBroken(true) : explain(error)),
    )
  }, [code])

  if (broken) {
    return <Shell title="HausMate"><p>{t('door.bad_invite')}</p><Button onClick={forgetInvite}>{t('do.close')}</Button></Shell>
  }
  return (
    <Shell title={t('door.join_title', { house: house || '…' })}>
      <Form submit={t('door.join')} onSubmit={async () => {
        if (await act('POST', '/join', { code, name, lang: lang.value })) forgetInvite()
      }}>
        <NameField value={name} onInput={setName} />
        <p class="note">{t('door.join_note')}</p>
      </Form>
    </Shell>
  )
}

function Start() {
  const [name, setName] = useState('')
  const [houseName, setHouseName] = useState('')
  return (
    <Form submit={t('door.start')} onSubmit={async () => {
      const made = await act('POST', '/houses', {
        name, house_name: houseName, lang: lang.value, currency: 'EUR',
        time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin',
      })
      if (made) go('home')
    }}>
      <NameField value={name} onInput={setName} />
      <Field label={t('door.house_name')} value={houseName} onInput={setHouseName} required maxLength={40} placeholder={t('door.house_example')} />
      <p class="note">{t('door.join_note')}</p>
    </Form>
  )
}

function CodeForm({ label, hint, submit, onCode }: { label: string; hint?: string; submit: string; onCode: (code: string) => unknown }) {
  const [text, setText] = useState('')
  return (
    <Form submit={submit} onSubmit={() => onCode(codeFrom(text))}>
      <Field label={label} hint={hint} value={text} onInput={setText} required autoComplete="off" />
    </Form>
  )
}

export function Door() {
  const [way, setWay] = useState<'start' | 'invite' | 'code' | null>(null)
  if (invite.value) return <Join code={invite.value} />
  const ways = { start: t('door.start'), invite: t('door.have_invite'), code: t('door.have_code') }
  return (
    <Shell title={way ? ways[way] : t('door.lead')}>
      {way === 'start' && <Start />}
      {way === 'invite' && (
        <CodeForm label={t('door.invite_code')} submit={t('door.next')} onCode={(code) => { invite.value = code }} />
      )}
      {way === 'code' && (
        <CodeForm
          label={t('door.device_code')} hint={t('door.device_help')} submit={t('door.sign_in')}
          onCode={(code) => act('POST', '/device-login', { code })}
        />
      )}
      {way
        ? <Button look="plain" onClick={() => setWay(null)}>{t('do.cancel')}</Button>
        : (
          <div class="ways">
            <Button look="main" onClick={() => setWay('start')}>{ways.start}</Button>
            <Button onClick={() => setWay('invite')}>{ways.invite}</Button>
            <Button onClick={() => setWay('code')}>{ways.code}</Button>
          </div>
        )}
    </Shell>
  )
}
