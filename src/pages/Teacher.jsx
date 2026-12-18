import { collection } from 'firebase/firestore'
import { useState } from 'react'
import { call, db, errorText } from '../lib/firebase.js'
import { useLive } from '../lib/live.js'
import { date, GRADES, LEVELS, Status } from '../ui.jsx'
import Decks from './Decks.jsx'
import Lessons from './Lessons.jsx'
import Studio from './Studio.jsx'

const times = (n) => (n === 1 ? '1 time' : `${n} times`)

export default function Teacher() {
  const [tab, setTab] = useState('students')
  return (
    <main className="page">
      <nav className="tabs" aria-label="Sections">
        {[['students', 'Students'], ['lessons', 'Lessons'], ['videos', 'Videos & movies'], ['games', 'Games']].map(([id, name]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{name}</button>
        ))}
      </nav>
      {{ students: <Students />, lessons: <Lessons />, videos: <Studio />, games: <Decks /> }[tab]}
    </main>
  )
}

function Students() {
  const students = useLive(() => collection(db, 'students'), 's')
  const results = useLive(() => collection(db, 'results'), 'r')
  const tutors = useLive(() => collection(db, 'tutors'), 't')
  const [find, setFind] = useState('')
  const [level, setLevel] = useState('')

  if (students.error || results.error || tutors.error) return <p className="error" role="alert">We couldn’t load the students. Reload the page.</p>
  if (!students.data || !results.data || !tutors.data) return <p className="loading" role="status">Loading…</p>
  const rows = students.data
    .filter((s) => (!level || s.level === level) && `${s.name} ${s.username}`.toLowerCase().includes(find.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <>
      <h1>Students</h1>
      <div className="filters">
        <input type="search" aria-label="Search by name or username" placeholder="Search by name or username" value={find} onChange={(e) => setFind(e.target.value)} />
        <select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">All levels</option>
          {LEVELS.map((l) => <option key={l}>{l}</option>)}
        </select>
      </div>
      {rows.length === 0 && <p className="note">{students.data.length ? 'No students match.' : 'No students yet. Tutors create their accounts.'}</p>}
      <div className="grid">
        {rows.map((s) => (
          <Row key={s.id} student={s} tutor={tutors.data.find((t) => t.id === s.tutorId)} result={results.data.find((r) => r.id === s.attemptId)} />
        ))}
      </div>
    </>
  )
}

function Row({ student: s, tutor, result: r }) {
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState('')
  async function retake() {
    setError('')
    try {
      await call('allowRetake', { studentId: s.id })
      setAsking(false)
    } catch (err) {
      setError(errorText(err))
    }
  }
  return (
    <section className="card">
      <div className="head"><h2>{s.name}</h2><Status student={s} /></div>
      <p>{GRADES[s.grade]}. Tutor: {tutor ? `${tutor.name}, ${tutor.phone}` : 'unknown'}</p>
      {r && <>
        <dl className="scores">
          {LEVELS.map((l) => (
            <div key={l}><dt>{l}</dt><dd><meter min="0" max={r.scores[l].total} value={r.scores[l].hits} /> {r.scores[l].hits}/{r.scores[l].total}</dd></div>
          ))}
        </dl>
        <p className="note">
          {date(r.finishedAt)}. {r.reason === 'time' ? `Time ran out, ${r.answered} of ${r.total} answered.` : `Answered ${r.answered} of ${r.total}.`}
          {r.leftPage > 0 && <b className="warn"> Left the page {times(r.leftPage)}.</b>}
          {r.reopened > 0 && <b className="warn"> Reopened the test {times(r.reopened)}.</b>}
        </p>
        {asking ? (
          <div className="row">
            <button className="btn" onClick={retake}>Yes, allow a new test</button>
            <button className="link" onClick={() => setAsking(false)}>Cancel</button>
          </div>
        ) : <button className="link" onClick={() => setAsking(true)}>Allow a new test</button>}
        {error && <p className="error" role="alert">{error}</p>}
      </>}
    </section>
  )
}
