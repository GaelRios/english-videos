import { useEffect, useRef, useState } from 'react'
import { call, errorText } from '../lib/firebase.js'

const SKILL = { grammar: 'Grammar', vocabulary: 'Vocabulary', reading: 'Reading', listening: 'Listening' }

// Al terminar, el servidor cambia al alumno a "done" y Student.jsx muestra el resultado solo.
export default function Exam() {
  const [view, setView] = useState(null)
  const [choice, setChoice] = useState(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [left, setLeft] = useState(null)
  const started = useRef(false)
  const heading = useRef(null)

  async function send(name, data) {
    setBusy(true)
    setError('')
    try {
      const next = await call(name, data)
      setChoice(null)
      setView({ ...next, endsAt: performance.now() + (next.msLeft ?? 0) })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }
  const load = () => send('startPlacement')
  const answer = (value) => send('answerPlacement', { attemptId: view.attemptId, index: view.index, choice: value })

  useEffect(() => {
    if (started.current) return
    started.current = true
    load()
  }, [])

  // Reloj: el que manda es el del servidor; al llegar a cero se le pide calificar
  useEffect(() => {
    if (!view || view.done) return
    const tick = () => {
      const ms = Math.max(0, view.endsAt - performance.now())
      setLeft(ms)
      if (ms === 0) { clearInterval(id); load() }
    }
    const id = setInterval(tick, 500)
    tick()
    return () => clearInterval(id)
  }, [view])

  useEffect(() => { heading.current?.focus() }, [view?.index])

  useEffect(() => {
    if (!view?.attemptId) return
    const onHide = () => { if (document.hidden) call('reportLeftPage', { attemptId: view.attemptId }).catch(() => {}) }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [view?.attemptId])

  if (!view) {
    return (
      <main className="page narrow">
        {error ? <><p className="error" role="alert">{error}</p><button className="btn" onClick={load}>Try again</button></> : <p className="loading" role="status">Preparing your test…</p>}
      </main>
    )
  }
  if (view.done) return <p className="loading" role="status">Checking your answers…</p>

  const { question: q, index, total } = view
  const secs = Math.ceil((left ?? 0) / 1000)
  return (
    <main className="page narrow exam">
      <div className="progress">
        <span>Question {index + 1} of {total}</span>
        <span className={secs <= 120 ? 'clock low' : 'clock'}>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span>
        <progress value={index} max={total} aria-label="Progress" />
      </div>
      <section className="card" key={index}>
        <p className="skill">{SKILL[q.skill]}</p>
        {q.passage && <blockquote>{q.passage}</blockquote>}
        {q.audio && <Listen src={q.audio} />}
        <h1 className="question" tabIndex={-1} ref={heading}>{q.prompt.replace('___', '_____')}</h1>
        <div className="options" role="radiogroup" aria-label="Answers">
          {q.options.map((text, i) => (
            <label key={i} className={choice === i ? 'option on' : 'option'}>
              <input type="radio" name="answer" checked={choice === i} disabled={busy} onChange={() => setChoice(i)} />
              <span>{text}</span>
            </label>
          ))}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="btn" disabled={busy || choice === null} onClick={() => answer(choice)}>{index + 1 === total ? 'Finish' : 'Next'}</button>
          <button className="btn second" disabled={busy} onClick={() => answer(null)}>I don’t know</button>
        </div>
      </section>
    </main>
  )
}

function Listen({ src }) {
  const audio = useRef(null)
  const [state, setState] = useState('idle')
  async function play() {
    try {
      audio.current.currentTime = 0
      await audio.current.play()
    } catch {
      setState('error')
    }
  }
  return (
    <div className="listen">
      <audio ref={audio} src={src} preload="auto" onPlay={() => setState('playing')} onEnded={() => setState('played')} />
      <button type="button" className="btn sound" onClick={play}>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" /><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        {state === 'playing' ? 'Playing…' : state === 'played' ? 'Listen again' : 'Play the audio'}
      </button>
      {state === 'error' && <p className="error" role="alert">The audio didn’t play. Press the button again.</p>}
    </div>
  )
}
