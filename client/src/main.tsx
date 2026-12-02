import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './design' // design system: fonts, textures, tp-* classes, spring curves
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
