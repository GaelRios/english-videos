import { useEffect, useState } from 'react'
import { go } from '../lib/router'
import { deleteVideo, listVideos, saveVideo, storageErrorMessage, teacher } from '../lib/db'
import { thumbnail } from '../lib/youtube'
import Icon from '../components/Icon'

export default function TeacherDashboard() {
  const [videos, setVideos] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [newPin, setNewPin] = useState('')
  const [pinSaved, setPinSaved] = useState(false)

  const load = () => {
    setError('')
    return listVideos().then(setVideos).catch((err) => setError(storageErrorMessage(err)))
  }
  useEffect(() => { load() }, [])

  async function remove(v) {
    if (!window.confirm(`¿Borrar "${v.title}"? Esta acción no se puede deshacer.`)) return
    try { await deleteVideo(v.id) } catch (err) { setError(storageErrorMessage(err)); return }
    load()
  }

  async function togglePublished(v) {
    if (!v.published && !v.lines?.length) {
      setNotice(`"${v.title}" todavía no tiene subtítulos. Ábrelo en "Editar" y pega la transcripción del video.`)
      return
    }
    setNotice('')
    try { await saveVideo({ ...v, published: !v.published }) } catch (err) { setError(storageErrorMessage(err)); return }
    load()
  }

  function changePin(e) {
    e.preventDefault()
    if (newPin.length < 4) return
    teacher.setPin(newPin)
    setNewPin('')
    setPinSaved(true)
  }

  return (
    <div className="page">
      {notice && (
        <div className="notice-error" role="alert">
          <p>{notice}</p>
          <button type="button" className="btn btn-white sm" onClick={() => setNotice('')}>Entendido</button>
        </div>
      )}
      {error && (
        <div className="notice-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn-white sm" onClick={load}>Intentar otra vez</button>
        </div>
      )}
      <div className="page-head">
        <h2 className="section-title"><span>Mis videos</span></h2>
        <button type="button" className="btn btn-red big" onClick={() => go('/profe/nuevo')}><Icon name="upload" /> Subir video</button>
      </div>

      {videos === null && <p className="empty">Cargando…</p>}
      {videos?.length === 0 && (
        <div className="empty">
          <p>Todavía no hay videos.</p>
          <button type="button" className="btn btn-yellow big" onClick={() => go('/profe/nuevo')}>Subir el primero</button>
        </div>
      )}

      <ul className="admin-list">
        {videos?.map((v) => (
          <li key={v.id} className="admin-item">
            <div className="thumb small">
              {thumbnail(v) ? <img src={thumbnail(v)} alt="" loading="lazy" /> : <Icon name="film" size={36} />}
            </div>
            <div className="admin-info">
              <h3>{v.title || 'Sin título'}</h3>
              <p className="meta">
                {v.source === 'mp4' ? 'Archivo MP4' : 'YouTube'} · {Math.round(v.end - v.start)} s ·{' '}
                {v.lines?.length ?? 0} subtítulos · {v.vocab?.length ?? 0} palabras
              </p>
              <button
                type="button"
                className={`badge ${v.published ? 'badge-on' : ''}`}
                onClick={() => togglePublished(v)}
                title="Cambiar si los alumnos lo pueden ver"
              >
                <Icon name={v.published ? 'eye' : 'eyeOff'} size={16} /> {v.published ? 'Visible para alumnos' : 'Oculto (borrador)'}
              </button>
            </div>
            <div className="admin-actions">
              <button type="button" className="btn btn-yellow" onClick={() => go(`/profe/editar/${v.id}`)}><Icon name="edit" /> Editar</button>
              <button type="button" className="btn btn-white" onClick={() => go(`/profe/ver/${v.id}`)}><Icon name="play" /> Ver</button>
              <button type="button" className="btn btn-white" onClick={() => remove(v)} aria-label={`Borrar ${v.title}`}><Icon name="trash" /></button>
            </div>
          </li>
        ))}
      </ul>

      <form className="panel-box pin-box" onSubmit={changePin}>
        <h3><Icon name="lock" /> Código del profe</h3>
        <p className="meta">Cámbialo para que los alumnos no entren al panel.</p>
        <div className="row">
          <input value={newPin} onChange={(e) => { setNewPin(e.target.value); setPinSaved(false) }} placeholder="Nuevo código (mín. 4)" inputMode="numeric" />
          <button type="submit" className="btn btn-white" disabled={newPin.length < 4}>Guardar</button>
        </div>
        {pinSaved && <p className="ok-text"><Icon name="check" size={18} /> Código cambiado</p>}
      </form>
    </div>
  )
}
