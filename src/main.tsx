import { render } from 'preact'
import '@fontsource-variable/gabarito'
import { App } from './app'
import { preferredLang, switchLang } from './i18n'
import { watchInstall } from './install'
import { followUrl } from './state'
import './style.css'
import { startTheme } from './theme'

startTheme()
watchInstall()
followUrl()
// Wait for the right language, so nobody sees English flash by first.
switchLang(preferredLang()).catch(() => switchLang('en')).then(() => render(<App />, document.getElementById('app')!))

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js')
