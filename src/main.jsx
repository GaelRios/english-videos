import '@fontsource-variable/figtree'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { protectPage } from './lib/protect.js'
import './styles.css'

protectPage()
createRoot(document.getElementById('root')).render(<App />)
