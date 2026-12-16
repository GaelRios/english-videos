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
    if (!email.trim() || !password) return setError('Escribe tu correo y tu contraseña.')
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
      <p className="home-question">¿Quién eres?</p>
      <div className="roles">
        <form className="role role-student" onSubmit={enterStudent}>
          <StudentArt />
          <h2>Soy alumno</h2>
          <p>Mira videos en inglés con subtítulos y juega para aprender.</p>
          <label className="field">
            <span>Tu nombre</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Sofía" maxLength={24} autoComplete="given-name" />
          </label>
          <button type="submit" className="btn btn-yellow big"><Icon name="play" /> ¡Ver videos!</button>
        </form>

        <form className="role role-teacher" onSubmit={enterTeacher}>
          <TeacherArt />
          <h2>Soy profe</h2>
          <p>Sube videos de YouTube y crea las tarjetas con sus subtítulos reales.</p>
          <label className="field">
            <span>Correo del profe</span>
            <input
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError('') }}
              type="email"
              placeholder="profe@correo.com"
              autoComplete="username"
              aria-invalid={Boolean(error)}
            />
          </label>
          <label className="field">
            <span>Contraseña</span>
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
            <Icon name="lock" /> {busy ? 'Entrando…' : 'Entrar al panel'}
          </button>
        </form>
      </div>
    </div>
  )
}
