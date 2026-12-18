import { collection, query, where } from 'firebase/firestore'
import { getDownloadURL, ref } from 'firebase/storage'
import { useEffect, useRef, useState } from 'react'
import { call, db, errorText, storage } from '../lib/firebase.js'
import { useLive } from '../lib/live.js'
import Games from './Games.jsx'
import Watch, { VideoList } from './Watch.jsx'

const SECTIONS = [
  { id: 'grammar', name: 'Grammar' },
  { id: 'reading', name: 'Reading' },
  { id: 'videos', name: 'Videos' },
  { id: 'movies', name: 'Movies' },
  { id: 'games', name: 'Games' },
]

// La clase del alumno: todo de su nivel, por secciones
export default function Classroom({ me }) {
  const [section, setSection] = useState(() => sessionStorage.getItem('section') ?? 'grammar')
  const [open, setOpen] = useState(null) // clase o video abierto
  const progress = useLive(() => query(collection(db, 'progress'), where('studentId', '==', me.id)), me.id)
  const scores = useLive(() => query(collection(db, 'scores'), where('studentId', '==', me.id)), `xp-${me.id}`)
  useEffect(() => { sessionStorage.setItem('section', section) }, [section])

  if (open?.kind === 'video') return <Watch video={open.item} onBack={() => setOpen(null)} />
  if (open?.kind === 'lesson') return <Lesson lesson={open.item} saved={progress.data?.find((p) => p.lessonId === open.item.id)} onBack={() => setOpen(null)} />
  // Puntos: aciertos en clases + mejores puntajes de juegos
  const xp = (progress.data ?? []).reduce((n, p) => n + (p.best ?? 0) * 10, 0) + (scores.data ?? []).reduce((n, s) => n + Math.round(s.best / 10), 0)
  const done = (progress.data ?? []).filter((p) => p.done).length
  return (
    <main className="page">
      <section className="hero">
        <div className="hero-text">
          <h1>Hi, {me.name.split(' ')[0]}</h1>
          <p className="note">{xp} points · {done} {done === 1 ? 'lesson' : 'lessons'} done</p>
        </div>
        <p className="badge">Level <b>{me.level}</b></p>
      </section>
      <nav className="tabs" aria-label="Sections">
        {SECTIONS.map((x) => (
          <button key={x.id} aria-current={section === x.id ? 'page' : undefined} onClick={() => setSection(x.id)}>{x.name}</button>
        ))}
      </nav>
      {section === 'games' && <Games me={me} />}
      {(section === 'videos' || section === 'movies') && <VideoList key={section} level={me.level} kind={section === 'movies' ? 'movie' : 'video'} onOpen={(item) => setOpen({ kind: 'video', item })} />}
      {(section === 'grammar' || section === 'reading') && <LessonList key={section} type={section} level={me.level} progress={progress.data ?? []} onOpen={(item) => setOpen({ kind: 'lesson', item })} />}
    </main>
  )
}

function LessonList({ type, level, progress, onOpen }) {
  const { data, error } = useLive(() => query(collection(db, 'lessons'), where('published', '==', true), where('level', '==', level), where('type', '==', type)), `${type}-${level}`)
  if (error) return <p className="error" role="alert">We couldn’t load this section. Reload the page.</p>
  if (!data) return <p className="loading" role="status">Loading…</p>
  if (data.length === 0) return <p className="note">Your teacher hasn’t added {type === 'grammar' ? 'grammar exercises' : 'readings'} for {level} yet.</p>
  return (
    <div className="grid">
      {[...data].sort((a, b) => a.title.localeCompare(b.title)).map((l) => {
        const p = progress.find((x) => x.lessonId === l.id && x.version === l.version)
        return (
          <button key={l.id} className={`card video-link ${type}`} onClick={() => onOpen(l)}>
            <span className="head">
              <span className="tag">{l.questions.length} questions</span>
              {p?.done ? <span className="tag level">{p.correct}/{p.total}</span> : p ? <span className="note">In progress</span> : <span className="note">New</span>}
            </span>
            <span className="title">{l.title}</span>
            <span className="go">{p?.done ? 'Practice again' : p ? 'Continue' : 'Start'}</span>
          </button>
        )
      })}
    </div>
  )
}

function Lesson({ lesson, saved, onBack }) {
  const resume = saved && saved.version === lesson.version && !saved.done ? saved.results.length : 0
  const [index, setIndex] = useState(saved?.done && saved.version === lesson.version ? null : resume) // null = resumen final
  const [restart, setRestart] = useState(false)
  const [picked, setPicked] = useState(null)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [score, setScore] = useState(saved?.version === lesson.version ? saved.correct : 0)
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus() }, [index])

  async function choose(i) {
    if (busy || result) return
    setBusy(true)
    setPicked(i)
    setError('')
    try {
      const r = await call('checkAnswer', { lessonId: lesson.id, index, choice: i, ...(restart && index === 0 && { restart: true }) })
      setResult(r)
      setScore((s) => s + (r.correct ? 1 : 0))
    } catch (err) {
      setPicked(null)
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }
  function next() {
    setPicked(null)
    setResult(null)
    setIndex(index + 1 === lesson.questions.length ? null : index + 1)
  }
  function again() {
    setRestart(true)
    setScore(0)
    setIndex(0)
  }

  const q = index !== null ? lesson.questions[index] : null
  return (
    <main className="page narrow">
      <button className="link" onClick={onBack}>Back to the class</button>
      <h1>{lesson.title}</h1>
      {lesson.type === 'grammar' && lesson.intro && <section className="card explain"><p className="skill">How it works</p><p>{lesson.intro}</p></section>}
      {lesson.type === 'reading' && <Reading lesson={lesson} />}
      {q && (
        <section className="card" key={index}>
          <div className="progress"><span>Question {index + 1} of {lesson.questions.length}</span><progress value={index} max={lesson.questions.length} aria-label="Progress" /></div>
          <h2 className="question" tabIndex={-1} ref={heading}>{q.prompt.replace('___', '_____')}</h2>
          <div className="options">
            {q.options.map((text, i) => {
              const state = result ? (i === result.answer ? 'right' : i === picked ? 'wrong' : '') : picked === i ? 'on' : ''
              return <button key={i} className={`option ${state}`} disabled={busy || Boolean(result)} onClick={() => choose(i)}>{text}</button>
            })}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {result && (
            <div className={result.correct ? 'feedback good' : 'feedback bad'} role="status">
              <b>{result.correct ? 'Correct!' : 'Not this time.'}</b>
              {result.explain && <span> {result.explain}</span>}
            </div>
          )}
          {result && <button className="btn" onClick={next}>{index + 1 === lesson.questions.length ? 'See my score' : 'Next'}</button>}
        </section>
      )}
      {index === null && (
        <section className="card center">
          <p>Your score</p>
          <p className="big">{score}/{lesson.questions.length}</p>
          <p className="lead">{score === lesson.questions.length ? 'Perfect! Great job.' : score >= lesson.questions.length * 0.7 ? 'Well done! Review the ones you missed.' : 'Keep practicing. Read the explanations and try again.'}</p>
          <div className="row">
            <button className="btn" onClick={again}>Try again</button>
            <button className="btn second" onClick={onBack}>Back to the class</button>
          </div>
        </section>
      )}
    </main>
  )
}

// Lectura con audio: voz grabada si la hay; si no, la voz en inglés del dispositivo
function Reading({ lesson }) {
  const [url, setUrl] = useState(null)
  const [speaking, setSpeaking] = useState(false)
  useEffect(() => {
    if (!lesson.audio) return
    getDownloadURL(ref(storage, `lessons/${lesson.id}`)).then(setUrl).catch(() => setUrl(null))
  }, [lesson.id, lesson.audio])
  useEffect(() => () => speechSynthesis?.cancel(), [])

  function speak() {
    if (speaking) { speechSynthesis.cancel(); return setSpeaking(false) }
    const say = new SpeechSynthesisUtterance(lesson.passage)
    const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))
    say.voice = voices.find((v) => /natural|neural|online|google/i.test(v.name)) ?? voices[0] ?? null
    say.lang = 'en-US'
    say.rate = 0.9
    say.onend = () => setSpeaking(false)
    speechSynthesis.speak(say)
    setSpeaking(true)
  }
  return (
    <section className="card">
      <p className="skill">Read and listen</p>
      {url ? <audio src={url} controls controlsList="nodownload" preload="none" /> : 'speechSynthesis' in window && (
        <button className="btn sound" onClick={speak}>{speaking ? 'Stop' : 'Listen'}</button>
      )}
      <div className="passage">{lesson.passage.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>
    </section>
  )
}
