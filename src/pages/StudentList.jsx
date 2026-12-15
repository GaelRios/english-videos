import { useEffect, useState } from 'react'
import { go } from '../lib/router'
import { listVideos, storageErrorMessage, student } from '../lib/db'
import { thumbnail } from '../lib/youtube'
import Icon from '../components/Icon'

export default function StudentList() {
  const [videos, setVideos] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    setError('')
    listVideos()
      .then((all) => setVideos(all.filter((v) => v.published)))
      .catch((err) => setError(storageErrorMessage(err)))
  }, [attempt])

  if (error) {
    return (
      <div className="page empty" role="alert">
        <p className="empty-title">No se pudieron cargar los videos</p>
        <p>{error}</p>
        <button type="button" className="btn btn-yellow big" onClick={() => setAttempt((a) => a + 1)}>Intentar otra vez</button>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="welcome">
        <p>¡Hola{student.name ? `, ${student.name}` : ''}!</p>
        <span>Elige un video para ver y jugar</span>
      </div>

      {videos === null && <p className="empty">Cargando…</p>}
      {videos?.length === 0 && <p className="empty">Tu profe todavía no ha subido videos. ¡Vuelve pronto!</p>}

      <ul className="video-grid">
        {videos?.map((v, i) => {
          const best = student.best(v.id)
          return (
            <li key={v.id} style={{ '--i': i }}>
              <button type="button" className="video-card" onClick={() => go(`/ver/${v.id}`)}>
                <div className="thumb">
                  {thumbnail(v) ? <img src={thumbnail(v)} alt="" loading="lazy" /> : <Icon name="film" size={48} />}
                  <span className="play-badge" aria-hidden="true"><Icon name="play" size={28} /></span>
                  <span className="dur">{Math.round(v.end - v.start)} s</span>
                </div>
                <div className="video-card-body">
                  <h3>{v.title}</h3>
                  {v.description && <p>{v.description}</p>}
                  <div className="tags">
                    <span className="tag"><Icon name="chat" size={16} /> {v.lines.length} frases</span>
                    {best ? <span className="tag tag-gold"><Icon name="trophy" size={16} /> {best.score}/{best.total}</span> : <span className="tag"><Icon name="game" size={16} /> ¡Juega!</span>}
                  </div>
                </div>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
