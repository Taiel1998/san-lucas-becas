import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/faustina/wght.css'
import './styles.css'
import App from './App'
import { Sesion } from './sesion'
import { Avisos } from './ui'

// Aplicación instalable y con arranque sin conexión. Solo en la versión compilada: en desarrollo estorbaría.
if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load', async () => {
  try {
    await navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js')
    const listo = await navigator.serviceWorker.ready
    const guardar = () => {
      const propios = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin) && !u.includes('/video/'))
      listo.active?.postMessage({ tipo: 'guardar', urls: [...new Set(propios)] })
    }
    for (const ms of [0, 5000, 20000]) setTimeout(guardar, ms)     // algunos archivos se piden después de la carga inicial
  } catch { /* sin soporte o sin permiso: la aplicación funciona igual, solo que no arranca sin conexión */ }
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <Avisos>
        <Sesion>
          <App />
        </Sesion>
      </Avisos>
    </HashRouter>
  </StrictMode>,
)
