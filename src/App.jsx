import { onIdTokenChanged, signOut } from 'firebase/auth'
import { useEffect, useState } from 'react'
import { auth, configured } from './lib/firebase.js'
import { SignIn, TeacherJoin, TutorSignup } from './pages/Access.jsx'
import Student from './pages/Student.jsx'
import Teacher from './pages/Teacher.jsx'
import Tutor from './pages/Tutor.jsx'

export default function App() {
  const [session, setSession] = useState(undefined) // undefined = cargando, null = sin sesión
  const [joining, setJoining] = useState(null) // null, 'tutor' o 'teacher'

  useEffect(() => onIdTokenChanged(auth, async (user) => {
    if (!user) return setSession(null)
    try {
      const { claims } = await user.getIdTokenResult()
      setSession({ user, role: claims.role ?? null })
    } catch {
      setSession(null)
    }
  }), [])

  if (!configured) return <main className="page narrow"><h1>Almost ready</h1><p>This site is not connected to its database yet.</p></main>
  if (session === undefined) return <p className="loading" role="status">Loading…</p>

  const leave = () => { setJoining(null); signOut(auth) }
  const { user, role } = session ?? {}
  // Con cuenta pero sin rol: el registro del tutor quedó a medias y aquí se termina
  const signup = user ? !role : Boolean(joining)
  return (
    <>
      <header className="bar">
        <span className="brand"><img src="/favicon.svg" alt="" width="34" height="34" />English Academy</span>
        {user && <button className="btn quiet" onClick={leave}>Sign out</button>}
      </header>
      {signup && joining === 'teacher' && <TeacherJoin user={user} onBack={user ? leave : () => setJoining(null)} />}
      {signup && joining !== 'teacher' && <TutorSignup user={user} onBack={user ? leave : () => setJoining(null)} onTeacher={() => setJoining('teacher')} />}
      {!signup && !user && <SignIn onJoin={() => setJoining('tutor')} onTeacher={() => setJoining('teacher')} />}
      {role === 'student' && <Student uid={user.uid} />}
      {role === 'tutor' && <Tutor uid={user.uid} />}
      {role === 'teacher' && <Teacher />}
    </>
  )
}
