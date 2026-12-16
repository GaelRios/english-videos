import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { teacher } from './lib/db'
import './styles.css'

// Recupera la sesión del profe antes de mostrar la app (máximo 5 s si el internet está lento)
Promise.race([teacher.init(), new Promise((r) => setTimeout(r, 5000))]).finally(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
