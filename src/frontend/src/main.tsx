import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AvatarPreview } from './preview/AvatarPreview.tsx'
import { CardPreview } from './preview/CardPreview.tsx'

// 设计样板页：?preview=avatar | card 只用于视觉评审，不影响正式页面。
const preview = new URLSearchParams(window.location.search).get('preview')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {preview === 'avatar' ? <AvatarPreview /> : preview === 'card' ? <CardPreview /> : <App />}
  </StrictMode>,
)
