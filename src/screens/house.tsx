import { useEffect, useState } from 'preact/hooks'
import type { Lang, Member, PartyRule, PhotoMode } from '../../shared/types'
import { CURRENCIES, LANGS } from '../../shared/types'
import { call, transport } from '../api'
import { LANG_NAMES, lang, t } from '../i18n'
import { canInstall, install, installed, isApple } from '../install'
import { act, chooseLang, explain, house, me, residents } from '../state'
import { chooseTheme, type Theme, theme, THEMES } from '../theme'
import { Button, Choice, CopyButton, Field, Magnet, Section } from '../ui/bits'
import { Header } from '../ui/header'
import { openSheet } from '../ui/sheet'

const inviteLink = () => `${transport.origin}/join/${house.value.house.invite_code}`

function Invite() {
  const link = inviteLink()
  return (
    <Section title={t('house.invite')}>
      <p>{t('house.invite_note')}</p>
      <p class="code small">{link}</p>
      <div class="row">
        {'share' in navigator && (
          <Button look="main" onClick={() => navigator.share({ title: 'HausMate', text: house.value.house.name, url: link }).catch(() => {})}>
            {t('do.share')}
          </Button>
        )}
        <CopyButton text={link} />
        {me.value.is_admin && (
          <Button look="plain" careful onClick={() => act('POST', '/house/invite')}>{t('house.new_link')}</Button>
        )}
      </div>
      {me.value.is_admin && <p class="note">{t('house.new_link')}: {t('house.new_link_note')}</p>}
    </Section>
  )
}

/** Shows a fresh one-time code. `note` says where to type it. */
function DeviceCode({ memberId, note }: { memberId?: string; note: string }) {
  const [code, setCode] = useState('')
  useEffect(() => {
    call<{ code: string }>('POST', '/device-code', { member_id: memberId }).then((answer) => setCode(answer.code), explain)
  }, [memberId])
  return (
    <>
      <p>{note}</p>
      <p class="code" aria-live="polite">{code ? `${code.slice(0, 4)}-${code.slice(4)}` : '…'}</p>
      {note !== t('house.device_note') && <p class="note">{t('house.device_note')}</p>}
    </>
  )
}

function Resident({ who }: { who: Member }) {
  const mine = who.id === me.value.id
  const tags = [mine && t('house.you'), who.is_admin && t('house.admin'), LANG_NAMES[who.lang]].filter(Boolean).join(', ')
  const row = (
    <>
      <Magnet who={who} large />
      <span class="grow stacked"><strong>{who.name}</strong><span class="muted">{tags}</span></span>
    </>
  )
  if (!me.value.is_admin || mine) return <li class="line">{row}</li>
  return (
    <li>
      <button type="button" class="entry" onClick={() => openSheet(who.name, (
        <div class="row">
          <Button onClick={() => openSheet(t('house.lost_device'), <DeviceCode memberId={who.id} note={t('house.device_note')} />)}>
            {t('house.lost_device')}
          </Button>
          <Button onClick={() => act('POST', `/members/${who.id}/admin`, { is_admin: !who.is_admin })}>
            {t(who.is_admin ? 'house.drop_admin' : 'house.make_admin')}
          </Button>
          <Button look="danger" careful onClick={() => act('POST', `/members/${who.id}/remove`)}>{t('house.remove')}</Button>
        </div>
      ))}>{row}</button>
    </li>
  )
}

function Me() {
  const [name, setName] = useState(me.value.name)
  const free = (color: number) => !residents.value.some((m) => m.color === color && m.id !== me.value.id)
  return (
    <Section title={t('house.me')}>
      <LanguageChoice />
      <Choice<Theme>
        legend={t('house.theme')} chosen={[theme.value]} onChange={([next]) => chooseTheme(next)}
        options={THEMES.map((value) => ({ value, label: t(`house.theme_${value}`) }))}
      />
      <div class="split">
        <Field label={t('door.your_name')} value={name} onInput={setName} maxLength={30} />
        {name.trim() && name.trim() !== me.value.name && (
          <Button look="main" onClick={() => act('PATCH', '/me', { name })}>{t('do.save')}</Button>
        )}
      </div>
      <Choice
        legend={t('house.color')} chosen={[String(me.value.color)]} onChange={([color]) => act('PATCH', '/me', { color: Number(color) })}
        options={Array.from({ length: 8 }, (_, color) => color).filter(free).map((color) => ({
          value: String(color), label: <Magnet who={{ ...me.value, color }} />,
        }))}
      />
      <div class="row">
        <Button onClick={() => openSheet(t('house.device'), <DeviceCode note={t('house.device_note')} />)}>{t('house.device')}</Button>
        {!installed() && (
          <Button onClick={() => openSheet(t('house.install'), isApple()
            ? <DeviceCode note={t('house.install_ios')} />
            : canInstall.value ? <Button look="main" onClick={install}>{t('house.install_now')}</Button> : <p>{t('house.install_other')}</p>)}
          >{t('house.install')}</Button>
        )}
      </div>
    </Section>
  )
}

export const LanguageChoice = () => (
  <Choice<Lang>
    legend={t('house.language')} chosen={[lang.value]} onChange={([next]) => chooseLang(next)}
    options={LANGS.map((value) => ({ value, label: LANG_NAMES[value] }))}
  />
)

function Rules() {
  const { name: current, photo_mode, party_rule, currency } = house.value.house
  const [name, setName] = useState(current)
  const change = (what: object) => act('PATCH', '/house', what)
  return (
    <Section title={t('house.rules')}>
      <Choice<PhotoMode>
        legend={t('house.photo')} chosen={[photo_mode]} onChange={([value]) => change({ photo_mode: value })}
        options={(['off', 'optional', 'required'] as const).map((value) => ({ value, label: t(`house.photo_${value}`) }))}
      />
      <Choice<PartyRule>
        legend={t('house.party_rule')} chosen={[party_rule]} onChange={([value]) => change({ party_rule: value })}
        options={(['everyone', 'majority'] as const).map((value) => ({ value, label: t(`house.party_${value}`) }))}
      />
      <div class="split">
        <Field label={t('house.name')} value={name} onInput={setName} maxLength={40} />
        {name.trim() && name.trim() !== current && <Button look="main" onClick={() => change({ name })}>{t('do.save')}</Button>}
        <div class="field">
          <label for="currency">{t('house.currency')}</label>
          <select id="currency" value={currency} onChange={(event) => change({ currency: event.currentTarget.value })}>
            {CURRENCIES.map((code) => <option key={code}>{code}</option>)}
          </select>
        </div>
      </div>
    </Section>
  )
}

export function HousePage() {
  const admin = me.value.is_admin
  const alone = residents.value.length === 1
  return (
    <>
      <Header title={t('nav.house')} />
      <main>
        <Invite />
        <Section title={t('house.people')}>
          <ul class="list">{residents.value.map((who) => <Resident key={who.id} who={who} />)}</ul>
        </Section>
        <Me />
        {admin && <Rules />}
        <Section title={t('house.leave')}>
          <p>{t(alone ? 'house.leave_last' : 'house.leave_note')}</p>
          <div class="row">
            <Button look="danger" careful onClick={() => act('POST', `/members/${me.value.id}/remove`)}>{t('house.leave')}</Button>
            <Button look="plain" careful onClick={() => act('POST', '/logout')}>{t('house.sign_out')}</Button>
          </div>
          {admin && !alone && (
            <>
              <p class="note">{t('house.delete_note')}</p>
              <Button look="danger" careful onClick={() => act('DELETE', '/house')}>{t('house.delete')}</Button>
            </>
          )}
        </Section>
      </main>
    </>
  )
}
