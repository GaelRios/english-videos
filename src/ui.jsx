import { useState } from 'react'
import { errorText } from './lib/firebase.js'

export const LEVELS = ['A1', 'A2', 'B1']
export const GRADES = { '1-secundaria': '1º de secundaria', '2-secundaria': '2º de secundaria', '3-secundaria': '3º de secundaria', '1-prepa': '1º de prepa' }

export function Field({ label, hint, children, ...input }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children ?? <input {...input} />}
      {hint && <small>{hint}</small>}
    </label>
  )
}

// Formulario con estado de envío y error. onSend recibe los datos como objeto.
export function Form({ onSend, button, children, ...rest }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const data = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true)
    setError('')
    try {
      await onSend(data)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} {...rest}>
      {children}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'One moment…' : button}</button>
    </form>
  )
}

// Escalera de niveles: el dibujo de la marca y también la forma de mostrar el resultado
export function Ladder({ level }) {
  const at = LEVELS.indexOf(level)
  return (
    <ol className="ladder" aria-label={level ? `Level ${level}` : 'Levels A1, A2 and B1'}>
      {LEVELS.map((l, i) => <li key={l} className={i === at ? 'here' : i < at ? 'done' : ''}><b>{l}</b></li>)}
    </ol>
  )
}

export function Status({ student }) {
  if (student.placement === 'done') return <span className="tag level">{student.level}</span>
  return <span className="tag">{student.placement === 'open' ? 'Test in progress' : 'Test pending'}</span>
}

export const date = (ts) => ts?.toDate().toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) ?? ''
