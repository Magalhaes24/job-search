import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { StoreProvider } from './store'
import App from './App'
import Porta from './admin/Porta'
import { ConfirmarProvider } from './components/Confirmar'
import LimiteErro, { recarregarSeVersaoAntiga } from './components/LimiteErro'
import { instalarApp } from './lib/versao'
import { vigiarFalhas } from './falhas'
import './styles.css'

vigiarFalhas()
instalarApp()

// Um ficheiro da versão anterior que já não existe no servidor: recarrega para apanhar a nova.
window.addEventListener('vite:preloadError', (e) => { if (recarregarSeVersaoAntiga()) e.preventDefault() })

if (import.meta.env.DEV) import('./dev/auditoria')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LimiteErro>
    <ConfirmarProvider>
      <Porta>
        <StoreProvider>
          <App />
        </StoreProvider>
      </Porta>
    </ConfirmarProvider>
    </LimiteErro>
  </StrictMode>,
)
