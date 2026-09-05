import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './i18n'
import App from './App.tsx'
import { initMetaPixel } from './lib/metaPixel'
import { captureSignupSource } from './lib/signupSource'

initMetaPixel()
captureSignupSource()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
