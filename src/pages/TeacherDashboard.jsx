import { useEffect, useState } from 'react'
import { go } from '../lib/router'
import { deleteVideo, listLocalVideos, listVideos, saveVideo, storageErrorMessage, uploadLocalVideo } from '../lib/db'
import { thumbnail } from '../lib/youtube'
import Icon from '../components/Icon'

export default function TeacherDashboard() {
  const [videos, setVideos] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [local, setLocal] = useState([])
  const [moving, setMoving] = useState(false)

  const load = () => {
    setError('')
    return listVideos({ mine: true }).then(setVideos).catch((err) => setError(storageErrorMessage(err)))
  }
  useEffect(() => {
    load()
    listLocalVideos().then(setLocal)
  }, [])

  // Pasa a la nube los videos que la versión anterior guardó solo en este navegador
  async function moveLocal() {
    setMoving(true)
    setError('')
    for (const v of local) {
      try { await uploadLocalVideo(v) } catch (err) { setError(`Couldn’t upload "${v.title}": ${storageErrorMessage(err)}`); break }
    }
    setLocal(await listLocalVideos())
    setMoving(false)
    load()
  }

  async function remove(v) {
    if (!window.confirm(`Delete "${v.title}"? This can’t be undone.`)) return
    try { await deleteVideo(v) } catch (err) { setError(storageErrorMessage(err)); return }
    load()
  }

  async function togglePublished(v) {
    if (!v.published && !v.lines?.length) {
      setNotice(`"${v.title}" has no subtitles yet. Open it with "Edit" and paste the video’s transcript.`)
      return
    }
    setNotice('')
    try { await saveVideo({ ...v, published: !v.published }) } catch (err) { setError(storageErrorMessage(err)); return }
    load()
  }

  return (
    <div className="page">
      {notice && (
        <div className="notice-error" role="alert">
          <p>{notice}</p>
          <button type="button" className="btn btn-white sm" onClick={() => setNotice('')}>OK</button>
        </div>
      )}
      {error && (
        <div className="notice-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn-white sm" onClick={load}>Try again</button>
        </div>
      )}
      {local.length > 0 && (
        <div className="notice-info" role="status">
          <p>
            There {local.length === 1 ? 'is' : 'are'} <b>{local.length}</b> {local.length === 1 ? 'video' : 'videos'} saved only on this computer
            (from before the cloud). Upload them so students can see them on any phone.
          </p>
          <button type="button" className="btn btn-yellow sm" onClick={moveLocal} disabled={moving}>
            <Icon name="upload" size={16} /> {moving ? 'Uploading…' : 'Upload to the cloud'}
          </button>
        </div>
      )}
      <div className="page-head">
        <h2 className="section-title"><span>My videos</span></h2>
        <button type="button" className="btn btn-red big" onClick={() => go('/profe/nuevo')}><Icon name="upload" /> Add video</button>
      </div>

      {videos === null && <p className="empty">Loading…</p>}
      {videos?.length === 0 && (
        <div className="empty">
          <p>No videos yet.</p>
          <button type="button" className="btn btn-yellow big" onClick={() => go('/profe/nuevo')}>Add the first one</button>
        </div>
      )}

      <ul className="admin-list">
        {videos?.map((v) => (
          <li key={v.id} className="admin-item">
            <div className="thumb small">
              {thumbnail(v) ? <img src={thumbnail(v)} alt="" loading="lazy" /> : <Icon name="film" size={36} />}
            </div>
            <div className="admin-info">
              <h3>{v.title || 'Untitled'}</h3>
              <p className="meta">
                {v.source === 'mp4' ? 'MP4 file' : 'YouTube'} · {Math.round(v.end - v.start)} s ·{' '}
                {v.lines?.length ?? 0} subtitles · {v.vocab?.length ?? 0} words
              </p>
              <button
                type="button"
                className={`badge ${v.published ? 'badge-on' : ''}`}
                onClick={() => togglePublished(v)}
                title="Change whether students can see it"
              >
                <Icon name={v.published ? 'eye' : 'eyeOff'} size={16} /> {v.published ? 'Visible to students' : 'Hidden (draft)'}
              </button>
            </div>
            <div className="admin-actions">
              <button type="button" className="btn btn-yellow" onClick={() => go(`/profe/editar/${v.id}`)}><Icon name="edit" /> Edit</button>
              <button type="button" className="btn btn-white" onClick={() => go(`/profe/ver/${v.id}`)}><Icon name="play" /> View</button>
              <button type="button" className="btn btn-white" onClick={() => remove(v)} aria-label={`Delete ${v.title}`}><Icon name="trash" /></button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
