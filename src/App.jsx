import { go, match, useRoute } from './lib/router'
import { student, teacher } from './lib/db'
import Logo from './components/Logo'
import Icon from './components/Icon'
import ErrorBoundary from './components/ErrorBoundary'
import Home from './pages/Home'
import StudentList from './pages/StudentList'
import Watch from './pages/Watch'
import TeacherDashboard from './pages/TeacherDashboard'
import VideoEditor from './pages/VideoEditor'

function NotFound() {
  return (
    <div className="page empty">
      <p className="empty-title">Esta página no existe</p>
      <button type="button" className="btn btn-yellow big" onClick={() => go('/')}>Ir al inicio</button>
    </div>
  )
}

// Decide qué pantalla mostrar y de quién es: 'home', 'student' o 'teacher'
function resolve(path) {
  let p
  if (path === '/' || path === '') return { zone: 'home', page: <Home /> }
  if (path === '/videos') return { zone: 'student', page: <StudentList /> }
  if ((p = match('/ver/:id', path))) return { zone: 'student', page: <Watch key={p.id} id={p.id} /> }

  if (path === '/profe' || path.startsWith('/profe/')) {
    // Sin código del profe: vuelve a la pantalla de inicio
    if (!teacher.loggedIn) return { zone: 'home', page: <Home /> }
    if (path === '/profe') return { zone: 'teacher', page: <TeacherDashboard /> }
    if (path === '/profe/nuevo') return { zone: 'teacher', page: <VideoEditor key="new" /> }
    if ((p = match('/profe/editar/:id', path))) return { zone: 'teacher', page: <VideoEditor key={p.id} id={p.id} /> }
    if ((p = match('/profe/ver/:id', path))) return { zone: 'teacher', page: <Watch key={`p-${p.id}`} id={p.id} preview /> }
  }
  return { zone: 'other', page: <NotFound /> }
}

export default function App() {
  const path = useRoute()
  const { zone, page } = resolve(path)
  const isHome = zone === 'home'
  const isTeacher = zone === 'teacher'

  function logout() {
    teacher.logout()
    go('/')
  }

  return (
    <div className="app">
      <header className={`topbar ${isHome ? 'is-home' : ''}`}>
        <button type="button" className="logo" onClick={() => go(isTeacher ? '/profe' : zone === 'student' ? '/videos' : '/')} aria-label="English Videos, inicio">
          <Logo big={isHome} />
        </button>
        {isHome && <p className="tagline">Videos en inglés con subtítulos en español</p>}
        {(isTeacher || zone === 'student') && (
          <div className="user-chip">
            <span className="user-name"><Icon name={isTeacher ? 'teacher' : 'user'} /> {isTeacher ? 'Profe' : student.name || 'Alumno'}</span>
            <button type="button" className="btn btn-white sm" onClick={isTeacher ? logout : () => go('/')}>
              {isTeacher ? <><Icon name="logout" size={16} /> Salir</> : 'Cambiar'}
            </button>
          </div>
        )}
      </header>
      <main>
        <ErrorBoundary resetKey={path}>{page}</ErrorBoundary>
      </main>
    </div>
  )
}
