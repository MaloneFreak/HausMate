import { signal } from '@preact/signals'

interface InstallPrompt extends Event { prompt(): Promise<void> }

let prompt: InstallPrompt | null = null
export const canInstall = signal(false)

/** Android and desktop browsers offer this. Safari has no such event, only its Share menu. */
export function watchInstall() {
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    prompt = event as InstallPrompt
    canInstall.value = true
  })
  addEventListener('appinstalled', () => { canInstall.value = false })
}

export const install = () => prompt?.prompt()

export const installed = () => matchMedia('(display-mode: standalone)').matches || 'standalone' in navigator && navigator.standalone === true

/** iPadOS introduces itself as a Mac, but no Mac has a touch screen. */
export const isApple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
