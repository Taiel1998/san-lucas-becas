import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/faustina/wght.css'
import './styles.css'
import App from './App'
import { Sesion } from './sesion'
import { Avisos } from './ui'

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
