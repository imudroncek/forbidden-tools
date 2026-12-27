import { render } from 'preact'
import './index.css'
import { App } from './app.tsx'
import { registerSW } from 'virtual:pwa-register'

// Cache the application shell for offline access to saved ruins.
registerSW({ immediate: true })

render(<App />, document.getElementById('app')!)
