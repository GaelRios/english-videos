import { collection, query, where } from 'firebase/firestore'
import { useState } from 'react'
import { call, db } from '../lib/firebase.js'
import { useLive } from '../lib/live.js'
import { date, Field, Form, GRADES, Ladder, Status } from '../ui.jsx'

export default function Tutor({ uid }) {
  const mine = (name) => () => query(collection(db, name), where('tutorId', '==', uid))
  const students = useLive(mine('students'), uid)
  const results = useLive(mine('results'), uid)
  const [adding, setAdding] = useState(false)

  if (students.error) return <main className="page"><p className="error" role="alert">We couldn’t load your students. Reload the page.</p></main>
  if (!students.data) return <p className="loading" role="status">Loading…</p>
  const open = adding || students.data.length === 0
  return (
    <main className="page">
      <div className="head">
        <h1>Your students</h1>
        {!open && students.data.length < 6 && <button className="btn" onClick={() => setAdding(true)}>Add a student</button>}
      </div>
      {open && <AddStudent onDone={() => setAdding(false)} canClose={students.data.length > 0} />}
      <div className="grid">
        {students.data.map((s) => <StudentCard key={s.id} student={s} result={results.data?.find((r) => r.id === s.attemptId)} />)}
      </div>
    </main>
  )
}

function AddStudent({ onDone, canClose }) {
  return (
    <section className="card add">
      <h2>Add a student</h2>
      <p>The student signs in with this username and password. Write them down before you save.</p>
      <Form button="Create student account" onSend={async (d) => { await call('createStudent', d); onDone() }}>
        <Field label="Student’s name" name="name" required minLength={2} maxLength={60} autoComplete="off" />
        <Field label="School year">
          <select name="grade" required defaultValue="">
            <option value="" disabled>Choose one</option>
            {Object.entries(GRADES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </Field>
        <Field label="Username" name="username" required minLength={4} maxLength={20} autoCapitalize="none" autoComplete="off" hint="4 to 20 letters or numbers, no spaces." />
        <Field label="Password" name="password" type="text" required minLength={8} autoComplete="off" hint="At least 8 characters. Don’t reuse one from another site." />
      </Form>
      {canClose && <button className="link" onClick={onDone}>Cancel</button>}
    </section>
  )
}

function StudentCard({ student: s, result }) {
  const [panel, setPanel] = useState(null)
  const [saved, setSaved] = useState(false)
  return (
    <section className="card">
      <div className="head"><h2>{s.name}</h2><Status student={s} /></div>
      <p>{GRADES[s.grade]}. Username: <b>{s.username}</b></p>
      {s.level ? <Ladder level={s.level} /> : <p className="note">{s.placement === 'open' ? 'The test is open and the clock is running.' : 'Ask them to sign in and take the placement test.'}</p>}
      {result && <p className="note">Test finished on {date(result.finishedAt)}.</p>}
      {saved && <p className="note" role="status">New password saved.</p>}
      {panel === null && (
        <div className="row">
          <button className="link" onClick={() => { setSaved(false); setPanel('password') }}>Change password</button>
          <button className="link danger" onClick={() => setPanel('delete')}>Delete account</button>
        </div>
      )}
      {panel === 'password' && (
        <Form button="Save new password" onSend={async (d) => { await call('resetStudentPassword', { studentId: s.id, password: d.password }); setSaved(true); setPanel(null) }}>
          <Field label="New password" name="password" type="text" required minLength={8} autoComplete="off" />
        </Form>
      )}
      {panel === 'delete' && (
        <Form className="deleting" button="Delete forever" onSend={() => call('deleteStudent', { studentId: s.id })}>
          <p>This deletes {s.name}’s account and all their results. You can’t undo it.</p>
        </Form>
      )}
      {panel && <button className="link" onClick={() => setPanel(null)}>Cancel</button>}
    </section>
  )
}
