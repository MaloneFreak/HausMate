import { computed, signal } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { t } from '../i18n'
import { Icon } from './icons'
import { Toasts } from './toasts'

const open = signal<{ title: string; body: ComponentChildren } | null>(null)

export const sheetIsOpen = computed(() => !!open.value)
export const openSheet = (title: string, body: ComponentChildren) => { open.value = { title, body } }
export const closeSheet = () => { open.value = null }

/** One native dialog for the whole app: it traps focus and closes with Escape or Back by itself. */
export function Sheet() {
  const dialog = useRef<HTMLDialogElement>(null)
  const content = open.value
  useLayoutEffect(() => {
    const element = dialog.current!
    if (content && !element.open) element.showModal()
    if (!content && element.open) element.close()
    element.scrollTop = 0
  }, [content])

  return (
    <dialog
      ref={dialog}
      aria-labelledby="sheet-title"
      // The event arrives a moment later, when the next sheet may already be open.
      onClose={() => { if (!dialog.current?.open) closeSheet() }}
      onClick={(event) => {
        // A tap beside the sheet closes it, but never throws away a half-filled form.
        if (event.target === dialog.current && !dialog.current?.querySelector('form')) closeSheet()
      }}
    >
      {content && (
        <div class="sheet">
          <div class="heading">
            <h2 id="sheet-title">{content.title}</h2>
            <button type="button" class="button plain" aria-label={t('do.close')} onClick={closeSheet}><Icon name="cross" /></button>
          </div>
          {content.body}
          {/* A modal dialog covers the rest of the page, so messages have to move in with it. */}
          <Toasts />
        </div>
      )}
    </dialog>
  )
}
