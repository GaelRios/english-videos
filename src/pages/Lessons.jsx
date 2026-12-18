import { collection, doc, getDoc } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { call, db, errorText } from '../lib/firebase.js'
import { useLive } from '../lib/live.js'
import { Field, LEVELS } from '../ui.jsx'

const KIND = { grammar: 'Grammar', reading: 'Reading' }
const blank = () => ({ prompt: '', options: ['', '', ''], answer: null, explain: '' })

// La profe: clases de gramática y lectura por nivel
export default function Lessons() {
  const { data, error } = useLive(() => collection(db, 'lessons'), 'all-lessons')
  const [level, setLevel] = useState('A1')
  const [editing, setEditing] = useState(null) // null = lista; {type} = nueva; {id} = guardada
  const [importing, setImporting] = useState(false)
  const [note, setNote] = useState('')

  async function importStarter() {
    setImporting(true)
    setNote('')
    try {
      const { added } = await call('importStarter')
      setNote(added ? `Added ${added} starter lessons.` : 'The starter lessons are already here.')
    } catch (err) {
      setNote(errorText(err))
    } finally {
      setImporting(false)
    }
  }

  if (editing) return <Editor start={editing} onClose={() => setEditing(null)} />
  if (error) return <p className="error" role="alert">We couldn’t load the lessons. Reload the page.</p>
  if (!data) return <p className="loading" role="status">Loading…</p>
  const rows = data.filter((l) => l.level === level).sort((a, b) => a.type.localeCompare(b.type) || a.title.localeCompare(b.title))
  return (
    <>
      <div className="head">
        <h1>Lessons</h1>
        <div className="row">
          <button className="btn" onClick={() => setEditing({ type: 'grammar', level })}>Add grammar</button>
          <button className="btn" onClick={() => setEditing({ type: 'reading', level })}>Add a reading</button>
        </div>
      </div>
      <div className="row">
        <Field label="Level">
          <select value={level} onChange={(e) => setLevel(e.target.value)}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
        </Field>
        <button className="link" disabled={importing} onClick={importStarter}>{importing ? 'Adding…' : 'Add the starter lessons'}</button>
      </div>
      {note && <p className="note" role="status">{note}</p>}
      {rows.length === 0 && <p className="note">No lessons for {level} yet. Add one, or add the starter lessons.</p>}
      <div className="grid">
        {rows.map((l) => <Saved key={l.id} lesson={l} onEdit={() => setEditing({ id: l.id })} />)}
      </div>
    </>
  )
}

function Saved({ lesson: l, onEdit }) {
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState('')
  const remove = () => call('deleteLesson', { id: l.id }).catch((err) => setError(errorText(err)))
  return (
    <section className="card">
      <div className="head"><span className="tag">{KIND[l.type]}</span><span className="tag level">{l.level}</span></div>
      <h2>{l.title}</h2>
      <p className="note">{l.questions.length} questions. {l.published ? 'Students can see it.' : 'Draft, only you can see it.'}</p>
      {asking && <p>This deletes the lesson and the students’ scores in it. You can’t undo it.</p>}
      <div className="row">
        {asking
          ? <><button className="link danger" onClick={remove}>Delete forever</button><button className="link" onClick={() => setAsking(false)}>Cancel</button></>
          : <><button className="link" onClick={onEdit}>Edit</button><button className="link danger" onClick={() => setAsking(true)}>Delete</button></>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}

function Editor({ start, onClose }) {
  const [id] = useState(start.id ?? doc(collection(db, 'lessons')).id)
  const [lesson, setLesson] = useState(start.id ? null : { type: start.type, level: start.level, title: '', intro: '', passage: '', questions: [blank()] })
  const [loadError, setLoadError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)

  // Una clase guardada: lo público de la base de datos y las respuestas del servidor (solo la profe)
  useEffect(() => {
    if (!start.id) return
    Promise.all([getDoc(doc(db, 'lessons', start.id)), call('lessonKey', { id: start.id })])
      .then(([snap, key]) => {
        const l = snap.data()
        setLesson({ ...l, intro: l.intro ?? '', passage: l.passage ?? '', questions: l.questions.map((q, i) => ({ ...q, answer: key.answers[i], explain: key.explain[i] ?? '' })) })
      })
      .catch(() => setLoadError(true))
  }, [start.id])
  useEffect(() => {
    if (!dirty) return
    const warn = (e) => e.preventDefault()
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [dirty])

  if (loadError) return <p className="error" role="alert">We couldn’t open this lesson. <button className="link" onClick={onClose}>Go back</button></p>
  if (!lesson) return <p className="loading" role="status">Loading…</p>

  const set = (change) => { setLesson({ ...lesson, ...change }); setDirty(true) }
  const setQ = (i, change) => set({ questions: lesson.questions.map((q, j) => (j === i ? { ...q, ...change } : q)) })
  const reading = lesson.type === 'reading'

  async function save(published) {
    // Revisión rápida aquí; el servidor revisa todo otra vez
    const missing = lesson.questions.findIndex((q) => q.answer === null || !q.options[q.answer]?.trim())
    if (missing >= 0) return setError(`Question ${missing + 1}: mark the correct answer.`)
    setBusy(true)
    setError('')
    try {
      const questions = lesson.questions.map((q) => {
        const kept = q.options.map((text, i) => ({ text, i })).filter((o) => o.text.trim())
        return { prompt: q.prompt, options: kept.map((o) => o.text), answer: kept.findIndex((o) => o.i === q.answer), explain: q.explain }
      })
      await call('saveLesson', { id, type: lesson.type, level: lesson.level, title: lesson.title, intro: lesson.intro, passage: lesson.passage, published, questions })
      setDirty(false)
      onClose()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="lesson-editor">
      <button className="link" onClick={() => (!dirty || confirm('Leave without saving?')) && onClose()}>Back to lessons</button>
      <h1>{start.id ? 'Edit' : 'New'} {reading ? 'reading' : 'grammar lesson'}</h1>
      <section className="card">
        <div className="filters">
          <Field label="Title" value={lesson.title} maxLength={100} onChange={(e) => set({ title: e.target.value })} />
          <Field label="Level">
            <select value={lesson.level} onChange={(e) => set({ level: e.target.value })}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
          </Field>
        </div>
        {reading
          ? <Field label="Reading" hint={lesson.audio ? 'It has a recorded voice. If you change the text, students hear the device voice instead.' : 'Students can listen with the device voice.'}>
              <textarea rows={9} value={lesson.passage} maxLength={4000} onChange={(e) => set({ passage: e.target.value })} />
            </Field>
          : <Field label="Explanation" hint="A short explanation students read before the exercises.">
              <textarea rows={5} value={lesson.intro} maxLength={4000} onChange={(e) => set({ intro: e.target.value })} />
            </Field>}
      </section>

      <h2>Questions</h2>
      <p className="note">{reading ? 'Ask about the reading.' : 'Use ___ for the blank.'} Fill in the circle next to the correct answer.</p>
      {lesson.questions.map((q, i) => (
        <fieldset key={i} className="card q-edit">
          <legend>Question {i + 1}</legend>
          <Field label="Question" value={q.prompt} maxLength={300} onChange={(e) => setQ(i, { prompt: e.target.value })} />
          <div className="answers">
            {q.options.map((text, j) => (
              <div key={j} className="answer">
                <input type="radio" name={`right-${i}`} aria-label={`Answer ${j + 1} is correct`} checked={q.answer === j} onChange={() => setQ(i, { answer: j })} />
                <input value={text} maxLength={150} placeholder={`Answer ${j + 1}`} aria-label={`Answer ${j + 1}`} onChange={(e) => setQ(i, { options: q.options.map((o, k) => (k === j ? e.target.value : o)) })} />
              </div>
            ))}
            {q.options.length < 4 && <button className="link" onClick={() => setQ(i, { options: [...q.options, ''] })}>Add an answer</button>}
          </div>
          <Field label="Why it’s correct (optional)" value={q.explain} maxLength={300} onChange={(e) => setQ(i, { explain: e.target.value })} />
          {lesson.questions.length > 1 && <button className="link danger" onClick={() => set({ questions: lesson.questions.filter((_, j) => j !== i) })}>Delete question</button>}
        </fieldset>
      ))}
      {lesson.questions.length < 30 && <button className="btn second" onClick={() => set({ questions: [...lesson.questions, blank()] })}>Add a question</button>}

      {start.id && <p className="note">If you change the questions or answers, students start this lesson again.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="btn" disabled={busy} onClick={() => save(true)}>{busy ? 'Saving…' : 'Publish'}</button>
        <button className="btn second" disabled={busy} onClick={() => save(false)}>Save draft</button>
      </div>
    </div>
  )
}
