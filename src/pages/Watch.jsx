import { collection, doc, getDoc, query, where } from 'firebase/firestore'
import { getDownloadURL, ref } from 'firebase/storage'
import { useEffect, useState } from 'react'
import { db, storage } from '../lib/firebase.js'
import { useLive } from '../lib/live.js'
import Stories from './Stories.jsx'

export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

// Videos publicados del nivel del alumno (las reglas no dejan ver otros)
export function VideoList({ level, kind = 'video', onOpen }) {
  const { data, error } = useLive(() => query(collection(db, 'videos'), where('published', '==', true), where('level', '==', level)), level)
  if (error) return <p className="error" role="alert">We couldn’t load the videos. Reload the page.</p>
  if (!data) return <p className="loading" role="status">Loading…</p>
  const rows = data.filter((v) => (v.kind ?? 'video') === kind).sort((a, b) => a.title.localeCompare(b.title))
  if (rows.length === 0) return <p className="note">Your teacher hasn’t added {kind === 'movie' ? 'movies' : 'videos'} for {level} yet.</p>
  return (
    <div className="grid">
      {rows.map((v) => (
        <button key={v.id} className="card video-link" onClick={() => onOpen(v)}>
          <span className="head"><span className="tag">{kind === 'movie' ? 'Movie' : 'Video'}</span><span className="note">{clock(v.duration)}</span></span>
          <span className="title">{v.title}</span>
          <span className="go"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor" /></svg>Watch</span>
        </button>
      ))}
    </div>
  )
}

export default function Watch({ video, onBack }) {
  const [state, setState] = useState(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let on = true
    Promise.all([getDownloadURL(ref(storage, `videos/${video.id}`)), getDoc(doc(db, 'cards', video.id))])
      .then(([url, snap]) => on && setState({ url, cards: snap.data().cards }))
      .catch(() => on && setError(true))
    return () => { on = false }
  }, [video.id])
  return (
    <main className="page narrow">
      <button className="link" onClick={onBack}>Back to the class</button>
      <h1>{video.title}</h1>
      {error && <p className="error" role="alert">We couldn’t open this video. Go back and try again.</p>}
      {!state && !error && <p className="loading" role="status">Loading…</p>}
      {state && <Stories {...state} startAuto={video.kind === 'movie'} saveKey={`place-${video.id}`} />}
    </main>
  )
}
