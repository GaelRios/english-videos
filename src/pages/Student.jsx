import { doc } from 'firebase/firestore'
import { useState } from 'react'
import { db } from '../lib/firebase.js'
import { useLive } from '../lib/live.js'
import Exam from './Exam.jsx'
import Classroom from './Classroom.jsx'


export default function Student({ uid }) {
  const { data: me, error } = useLive(() => doc(db, 'students', uid), uid)
  const [testing, setTesting] = useState(false)
  // El área del alumno tiene su propio estilo, oscuro y con más color

  if (error || me === null) return <main className="page narrow"><p className="error" role="alert">We couldn’t load your account. Reload the page or ask your tutor.</p></main>
  if (!me) return <p className="loading" role="status">Loading…</p>
  if (testing && me.placement !== 'done') return <Exam />

  if (me.placement === 'done') return <Classroom me={me} />
  return (
    <main className="page narrow">
      <section className="card">
        <h1>Hi, {me.name.split(' ')[0]}!</h1>
        <p className="lead">This test finds the right level for you. It isn’t for a grade.</p>
        <ul className="rules">
          <li><b>24 questions in 25 minutes.</b> They get harder as you go.</li>
          <li><b>Some have audio.</b> Use headphones if you can.</li>
          <li><b>You can’t go back</b>, and you take it once.</li>
          <li><b>Not sure?</b> Press “I don’t know”. A lucky guess can put you in a level that’s too hard.</li>
          <li><b>Stay on this page.</b> Your teacher can see if you leave it.</li>
        </ul>
        <button className="btn" onClick={() => setTesting(true)}>{me.placement === 'open' ? 'Continue the test' : 'Start the test'}</button>
        {me.placement === 'open' && <p className="note">The clock is still running.</p>}
      </section>
    </main>
  )
}
