import { createRoot } from 'react-dom/client'
import { App } from './app/App.tsx'
import { EngineClient } from './engine/client.ts'
import './styles.css'

// Keeps all files on the device, so that the page works without a connection.
// Only after the program is loaded: then the big files come from the cache of the browser instead of a second download.
/** Ends when nothing is being downloaded any more. */
async function keepOffline() {
  if (!import.meta.env.PROD || !navigator.serviceWorker) return
  try {
    const kept = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
    if (kept.active) await kept.update()
    const coming = kept.installing
    if (coming) await new Promise<void>((done) => { coming.onstatechange = () => { if (coming.state !== 'installing') done() } })
  } catch { /* no connection or not allowed: the page works, only not offline */ }
}
createRoot(document.getElementById('root')!).render(<App onLoaded={keepOffline} />)

// The browser test drives the engine through this. Not part of the finished build.
if (import.meta.env.DEV || import.meta.env.MODE === 'test') Object.assign(window, { EngineClient })
