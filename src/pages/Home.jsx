import { useEffect, useState } from 'react'
import { go } from '../lib/router'
import { student, teacher } from '../lib/db'
import Icon from '../components/Icon'
import { StudentArt, TeacherArt } from '../components/Illustrations'

export default function Home() {
  const [name, setName] = useState(student.name)
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [error, setError] = useState('')
  const firstTime = !teacher.hasPin

  // Volver al inicio cierra la sesión del profe: así el siguiente que use el equipo no entra a su panel
  useEffect(() => { teacher.logout() }, [])

  function enterStudent(e) {
    e.preventDefault()
    teacher.logout()
    student.name = name.trim()
    go('/videos')
  }

  function enterTeacher(e) {
    e.preventDefault()
    if (firstTime) {
      if (pin.length < 4) return setError('El código debe tener al menos 4 caracteres.')
      if (pin !== pin2) return setError('Los dos códigos no coinciden.')
      teacher.setPin(pin)
      teacher.login()
      return go('/profe')
    }
    const result = teacher.check(pin)
    if (result === 'ok') {
      teacher.login()
      go('/profe')
    } else if (result === 'wrong') {
      setError('Código incorrecto.')
      setPin('')
    } else {
      setError(`Demasiados intentos. Espera ${result} segundos.`)
      setPin('')
    }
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
            <span>{firstTime ? 'Crea tu código de profe' : 'Código del profe'}</span>
            <input
              value={pin}
              onChange={(e) => { setPin(e.target.value); setError('') }}
              type="password"
              placeholder={firstTime ? 'Mínimo 4 caracteres' : '••••'}
              autoComplete={firstTime ? 'new-password' : 'current-password'}
              aria-invalid={Boolean(error)}
            />
          </label>
          {firstTime && (
            <label className="field">
              <span>Repite el código</span>
              <input value={pin2} onChange={(e) => { setPin2(e.target.value); setError('') }} type="password" autoComplete="new-password" />
            </label>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-white big">
            <Icon name="lock" /> {firstTime ? 'Crear código y entrar' : 'Entrar al panel'}
          </button>
          {firstTime && <p className="role-hint">Es la primera vez: el profe elige su código. No lo compartas con los alumnos.</p>}
        </form>
      </div>
    </div>
  )
}
