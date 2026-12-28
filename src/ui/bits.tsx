import type { ComponentChildren, InputHTMLAttributes } from 'preact'
import { useEffect, useId, useRef, useState } from 'preact/hooks'
import type { Label, Member } from '../../shared/types'
import { transport } from '../api'
import { named, t } from '../i18n'
import { Icon } from './icons'

/** A roommate as a coloured magnet. The colour means the same person everywhere. */
export const Magnet = ({ who, large }: { who: Member; large?: boolean }) => (
  <span class={'magnet' + (large ? ' large' : '') + (who.active ? '' : ' gone')} style={`--who: var(--person-${who.color})`} aria-hidden="true">
    {[...who.name][0]?.toUpperCase()}
  </span>
)

export const Person = ({ who }: { who: Member }) => (
  <span class="person"><Magnet who={who} />{who.name}</span>
)

interface ButtonProps {
  children: ComponentChildren
  onClick: () => unknown
  look?: 'main' | 'soft' | 'plain' | 'danger'
  /** Asks for a second tap, for things that hurt when tapped by mistake. */
  careful?: boolean
  label?: string
  disabled?: boolean
}

/** A button that cannot be tapped twice while it is working. */
export function Button({ children, onClick, look = 'soft', careful, label, disabled }: ButtonProps) {
  const [busy, setBusy] = useState(false)
  const [armed, setArmed] = useState(false)
  const mounted = useRef(true)
  useEffect(() => () => { mounted.current = false }, [])
  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(timer)
  }, [armed])

  const tap = async () => {
    if (careful && !armed) return setArmed(true)
    setBusy(true)
    try {
      await onClick()
    } finally {
      if (mounted.current) {
        setBusy(false)
        setArmed(false)
      }
    }
  }
  return (
    <button type="button" class={`button ${look}${armed ? ' armed' : ''}`} disabled={busy || disabled} aria-label={label} onClick={tap}>
      {armed ? t('do.sure') : children}
    </button>
  )
}

/** A form that keeps its button locked while saving. */
export function Form({ children, submit, onSubmit }: { children: ComponentChildren; submit: string; onSubmit: () => unknown }) {
  const [busy, setBusy] = useState(false)
  const mounted = useRef(true)
  useEffect(() => () => { mounted.current = false }, [])
  return (
    <form onSubmit={async (event) => {
      event.preventDefault()
      setBusy(true)
      try {
        await onSubmit()
      } finally {
        if (mounted.current) setBusy(false)
      }
    }}>
      {children}
      <button class="button main wide" disabled={busy}>{submit}</button>
    </form>
  )
}

interface FieldProps {
  label: string
  value: string | number
  onInput: (value: string) => void
  type?: string
  hint?: string
  long?: boolean
  required?: boolean
  maxLength?: number
  min?: string | number
  max?: string | number
  inputMode?: 'decimal' | 'numeric' | 'text'
  autoComplete?: string
  placeholder?: string
}

export function Field({ label, hint, long, onInput, ...rest }: FieldProps) {
  const id = useId()
  const props = { id, ...rest, onInput: (event: Event) => onInput((event.target as HTMLInputElement).value) }
  return (
    <div class="field">
      <label for={id}>{label}</label>
      {long ? <textarea rows={2} {...props} /> : <input {...(props as InputHTMLAttributes<HTMLInputElement>)} />}
      {hint && <p class="note">{hint}</p>}
    </div>
  )
}

interface ChoiceProps<T extends string> {
  legend: string
  options: { value: T; label: ComponentChildren }[]
  chosen: T[]
  onChange: (chosen: T[]) => void
  /** Any number of answers instead of one. */
  many?: boolean
  children?: ComponentChildren
}

export function Choice<T extends string>({ legend, options, chosen, onChange, many, children }: ChoiceProps<T>) {
  const name = useId()
  return (
    <fieldset>
      <legend>{legend}</legend>
      <div class="chips">
        {options.map(({ value, label }) => (
          <label class="chip" key={value}>
            <input
              type={many ? 'checkbox' : 'radio'}
              name={name}
              checked={chosen.includes(value)}
              onChange={() => onChange(
                !many ? [value] : chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value],
              )}
            />
            <span>{label}</span>
          </label>
        ))}
        {children}
      </div>
    </fieldset>
  )
}

export const personOptions = (people: Member[]) => people.map((who) => ({ value: who.id, label: <Person who={who} /> }))

/** Preset names to tap, plus a box for anything that is not on the list. */
export function Labels({ legend, own, presets, chosen, onChange }: {
  legend: string
  own: string
  presets: readonly Label[]
  chosen: Label[]
  onChange: (chosen: Label[]) => void
}) {
  const [text, setText] = useState('')
  const add = () => {
    const word = text.trim()
    if (word && !word.startsWith('@') && !chosen.includes(word)) onChange([...chosen, word])
    setText('')
  }
  const all = [...presets, ...chosen.filter((label) => !presets.includes(label))]
  return (
    <div class="labels">
      <Choice many legend={legend} options={all.map((value) => ({ value, label: named(value) }))} chosen={chosen} onChange={onChange} />
      <div class="addown">
        <input
          aria-label={own} placeholder={own} value={text} maxLength={60}
          onInput={(event) => setText(event.currentTarget.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add() } }}
          onBlur={add}
        />
        <Button onClick={add} label={t('do.add')}><Icon name="plus" /></Button>
      </div>
    </div>
  )
}

export const Section = ({ title, children, action }: { title: string; children: ComponentChildren; action?: ComponentChildren }) => (
  <section>
    <div class="heading"><h2>{title}</h2>{action}</div>
    {children}
  </section>
)

export function Photo({ id, alt }: { id: string; alt: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let current = true
    void Promise.resolve(transport.photoUrl(id)).then((found) => { if (current) setUrl(found) })
    return () => { current = false }
  }, [id])
  return url ? <img class="photo" src={url} alt={alt} loading="lazy" /> : null
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button onClick={async () => {
      await navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})
    }}>{copied ? t('do.copied') : t('do.copy')}</Button>
  )
}
