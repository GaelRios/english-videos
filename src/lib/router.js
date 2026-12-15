import { useEffect, useRef, useState } from 'react'

// Navegación simple con "#/ruta" (funciona en cualquier hosting estático)

// Una pantalla puede pedir confirmación antes de salir (por ejemplo, con cambios sin guardar)
let guard = null
export function setNavGuard(fn) { guard = fn }

const readPath = () => (window.location.hash || '#/').slice(1)

export function useRoute() {
  const [path, setPath] = useState(readPath)
  const current = useRef(path)
  useEffect(() => {
    const onChange = () => {
      const next = readPath()
      if (next === current.current) return
      if (guard && !guard()) {
        // Se canceló la salida: vuelve a la dirección anterior sin recargar
        window.history.replaceState(null, '', `#${current.current}`)
        return
      }
      current.current = next
      setPath(next)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return path
}

export function go(path) {
  window.location.hash = path
}

function safeDecode(s) {
  try { return decodeURIComponent(s) } catch { return null }
}

export function match(pattern, path) {
  const p = pattern.split('/')
  const s = path.split('/')
  if (p.length !== s.length) return null
  const params = {}
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) {
      const value = safeDecode(s[i])
      if (!value) return null // vacío o mal escrito: no coincide
      params[p[i].slice(1)] = value
    } else if (p[i] !== s[i]) return null
  }
  return params
}
