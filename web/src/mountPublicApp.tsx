import { StrictMode } from 'react'
import { ThemeProvider } from './components/Appearance'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './PublicApp'
import { LanguageProvider } from './i18n/LanguageContext'
import { DataVersionProvider } from './data/DataVersionContext'
import type { DataVersionConfig } from './data/sources'
import './styles.css'
import './widePages.css'

export function mountPublicApp(config?: DataVersionConfig) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <HashRouter>
        <LanguageProvider>
          <ThemeProvider>
            <DataVersionProvider config={config}>
              <App />
            </DataVersionProvider>
          </ThemeProvider>
        </LanguageProvider>
      </HashRouter>
    </StrictMode>,
  )
}
