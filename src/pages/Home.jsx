import { useEffect, useState } from 'react'
import { go } from '../lib/router'
import { student, teacher } from '../lib/db'
import Icon from '../components/Icon'
import { StudentArt, TeacherArt } from '../components/Illustrations'

export default function Home() {
  const [name, setName] = useState(student.name)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Volver al inicio cierra la sesión del profe: así el siguiente que use el equipo no entra a su panel
  useEffect(() => { teacher.logout() }, [])

  function enterStudent(e) {
    e.preventDefault()
    teacher.logout()
    student.name = name.trim()
    go('/videos')
  }

  async function enterTeacher(e) {
    e.preventDefault()
    if (!email.trim() || !password) return setError('Type your email and password.')
    setBusy(true)
    const err = await teacher.login(email.trim(), password)
    setBusy(false)
    if (err) {
      setError(err)
      setPassword('')
      return
    }
    go('/profe')
  }

  return (
    <div className="home">
      <p className="home-question">Who are you?</p>
      <div className="roles">
        <form className="role role-student" onSubmit={enterStudent}>
          <StudentArt />
          <h2>I’m a student</h2>
          <p>Watch English videos with subtitles and play games to learn.</p>
          <label className="field">
            <span>Your name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sofia" maxLength={24} autoComplete="given-name" />
          </label>
          <button type="submit" className="btn btn-yellow big"><Icon name="play" /> Watch videos!</button>
        </form>

        <form className="role role-teacher" onSubmit={enterTeacher}>
          <TeacherArt />
          <h2>I’m a teacher</h2>
          <p>Add YouTube videos and make cards with their real subtitles.</p>
          <label className="field">
            <span>Teacher email</span>
            <input
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError('') }}
              type="email"
              placeholder="teacher@email.com"
              autoComplete="username"
              aria-invalid={Boolean(error)}
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError('') }}
              type="password"
              placeholder="••••••"
              autoComplete="current-password"
              aria-invalid={Boolean(error)}
            />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-white big" disabled={busy}>
            <Icon name="lock" /> {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}
