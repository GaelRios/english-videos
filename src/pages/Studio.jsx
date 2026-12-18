import { collection, doc, getDoc } from 'firebase/firestore'
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage'
import { useEffect, useRef, useState } from 'react'
import { call, db, errorText, storage } from '../lib/firebase.js'
import { useLive } from '../lib/live.js'
import { checkFile, LIMIT_MB, makeCards, problemText } from '../lib/subtitles.js'
import { Field, LEVELS } from '../ui.jsx'
import { clock } from './Watch.jsx'
import { tidyCards } from '../lib/cards.js'

export default function Studio() {
  const { data, error } = useLive(() => collection(db, 'videos'), 'all')
  const [editing, setEditing] = useState(null) // null = lista, 'new' = video nuevo, objeto = video guardado

  if (editing) return <Editor video={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
  if (error) return <p className="error" role="alert">We couldn’t load the videos. Reload the page.</p>
  if (!data) return <p className="loading" role="status">Loading…</p>
  return (
    <>
      <div className="head"><h1>Videos and movies</h1><button className="btn" onClick={() => setEditing('new')}>Add a video or movie</button></div>
      {data.length === 0 && <p className="note">Nothing yet. Add one from this computer and the subtitles are made for you.</p>}
      <div className="grid">
        {[...data].sort((a, b) => (a.kind ?? 'video').localeCompare(b.kind ?? 'video') || a.title.localeCompare(b.title)).map((v) => <Saved key={v.id} video={v} onEdit={() => setEditing(v)} />)}
      </div>
    </>
  )
}

function Saved({ video: v, onEdit }) {
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState('')
  const remove = () => call('deleteVideo', { id: v.id }).catch((err) => setError(errorText(err)))
  return (
    <section className="card">
      <div className="head"><span className="tag">{v.kind === 'movie' ? 'Movie' : 'Video'}</span><span className="tag level">{v.level}</span></div>
      <h2>{v.title}</h2>
      <p className="note">{clock(v.duration)}. {v.published ? 'Students can see it.' : 'Draft, only you can see it.'}</p>
      {asking && <p>This deletes the video and its cards. You can’t undo it.</p>}
      <div className="row">
        {asking
          ? <><button className="link danger" onClick={remove}>Delete forever</button><button className="link" onClick={() => setAsking(false)}>Cancel</button></>
          : <><button className="link" onClick={onEdit}>Edit</button><button className="link danger" onClick={() => setAsking(true)}>Delete</button></>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}

const STEP = {
  sound: 'Opening the sound of the video',
  download: 'Getting the listening tools ready. The first time takes a few minutes',
  listen: 'Listening to the English',
  translate: 'Translating to Spanish',
}

function Editor({ video: saved, onClose }) {
  const player = useRef(null)
  const job = useRef(null)
  const id = useRef(saved?.id ?? doc(collection(db, 'videos')).id)
  const uploaded = useRef(Boolean(saved))
  const [file, setFile] = useState(null)
  const [url, setUrl] = useState(null)
  const [title, setTitle] = useState(saved?.title ?? '')
  const [level, setLevel] = useState(saved?.level ?? '')
  const [kind, setKind] = useState(saved?.kind ?? 'video')
  const [rights, setRights] = useState(Boolean(saved?.rights))
  const [shown, setShown] = useState(100) // tarjetas visibles: una película tiene miles
  const [cards, setCards] = useState([])
  const [duration, setDuration] = useState(saved?.duration ?? 0)
  const [step, setStep] = useState(null) // [paso, avance] mientras se generan las tarjetas
  const [sending, setSending] = useState(null) // avance de subida, 0 a 1
  const [dirty, setDirty] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!saved) return
    Promise.all([getDownloadURL(ref(storage, `videos/${saved.id}`)), getDoc(doc(db, 'cards', saved.id))])
      .then(([link, snap]) => { setUrl(link); setCards(withKeys(snap.data().cards)) })
      .catch(() => setError('We couldn’t open this video. Go back and try again.'))
  }, [saved])
  useEffect(() => () => job.current?.cancel(), [])
  useEffect(() => {
    if (!dirty) return
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  async function listen(video) {
    setError('')
    job.current = makeCards(video, (name, value) => setStep([name, value]))
    try {
      setCards(withKeys(await job.current.done))
    } catch (err) {
      if (err.message !== 'cancelled') setError(problemText(err))
    } finally {
      setStep(null)
    }
  }
  function choose(e) {
    const picked = e.target.files[0]
    e.target.value = ''
    if (!picked) return
    setError('')
    // Un archivo grande es una película
    const as = picked.size > LIMIT_MB.video * 1024 * 1024 ? 'movie' : kind
    try {
      checkFile(picked, as)
    } catch (err) {
      return setError(problemText(err))
    }
    setKind(as)
    if (url) URL.revokeObjectURL(url)
    setFile(picked)
    setUrl(URL.createObjectURL(picked))
    setCards([])
    setDirty(true)
    if (!title) setTitle(picked.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').slice(0, 100))
    listen(picked)
  }

  const change = (key, part) => {
    setDirty(true)
    setCards((all) => all.map((c) => {
      if (c.key !== key) return c
      const next = { ...c, ...part }
      // Si cambia el número de palabras, ya no se sabe cuándo se dice cada una
      if (part.en !== undefined && next.w && part.en.trim().split(/\s+/).length !== next.w.length) delete next.w
      return next
    }))
  }
  const remove = (key) => { setDirty(true); setCards((all) => all.filter((c) => c.key !== key)) }
  function add() {
    const start = Math.round(player.current.currentTime * 100) / 100
    setDirty(true)
    setCards((all) => [...all, { key: crypto.randomUUID(), start, end: start + 2, en: '', es: '' }].sort((a, b) => a.start - b.start))
  }
  function play(card) {
    player.current.currentTime = card.start
    player.current.play().catch(() => {})
  }

  async function save(published) {
    setError('')
    if (title.trim().length < 2) return setError('Write a title.')
    if (!level) return setError('Choose the level.')
    const which = (i) => `Card ${i + 1} (at ${clock(cards[i].start)})`
    const empty = cards.findIndex((c) => !c.en.trim())
    if (empty >= 0) return setError(`${which(empty)} has no English text. Write it or delete the card.`)
    const long = cards.findIndex((c) => c.en.trim().length > 300 || c.es.trim().length > 300)
    if (long >= 0) return setError(`${which(long)} is too long. Keep it under 300 letters or split it in two.`)
    const noSpanish = cards.findIndex((c) => !c.es.trim())
    if (published && noSpanish >= 0) return setError(`${which(noSpanish)} has no Spanish text. Write it or save a draft.`)
    if (cards.length > 3000) return setError('This has more than 3000 cards. Delete some or split the movie in two parts.')
    if (published && kind === 'movie' && !rights) return setError('Confirm that you can show this movie to your students.')
    setSending(0)
    try {
      if (!uploaded.current) {
        const task = uploadBytesResumable(ref(storage, `videos/${id.current}`), file, { contentType: file.type })
        task.on('state_changed', (s) => setSending(s.bytesTransferred / s.totalBytes))
        await task
        uploaded.current = true
      }
      setSending(1)
      await call('saveVideo', { id: id.current, title, level, kind, rights: kind === 'movie' && rights, published, duration, cards: tidyCards(cards) })
      onClose()
    } catch (err) {
      setError(errorText(err))
      setSending(null)
    }
  }

  const busy = step !== null || sending !== null
  return (
    <>
      <div className="head">
        <h1>{saved ? `Edit ${kind}` : 'Add a video or movie'}</h1>
        {leaving
          ? <span className="row">You’ll lose your changes. <button className="link danger" onClick={onClose}>Leave</button><button className="link" onClick={() => setLeaving(false)}>Stay</button></span>
          : <button className="link" disabled={sending !== null} onClick={() => (dirty ? setLeaving(true) : onClose())}>Back to videos</button>}
      </div>
      <div className="studio">
        <section className="card setup">
          {url && <video ref={player} src={url} controls playsInline onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)} />}
          {!uploaded.current && !busy && (
            <label className={file ? 'btn second pick' : 'btn pick'}>
              {file ? 'Choose another video' : 'Choose a video from this computer'}
              <input type="file" accept="video/*" onChange={choose} />
            </label>
          )}
          {!file && !saved && <p className="note">Use your own videos, in English. MP4 works best: up to {LIMIT_MB.video} MB for videos and 2 GB for movies.</p>}
          <Field label="Type">
            <select value={kind} disabled={Boolean(file) || uploaded.current} onChange={(e) => { setKind(e.target.value); setDirty(true) }}>
              <option value="video">Short video (practice one sentence at a time)</option>
              <option value="movie">Movie (plays with cards that follow it)</option>
            </select>
          </Field>
          <Field label="Title" value={title} maxLength={100} onChange={(e) => { setTitle(e.target.value); setDirty(true) }} />
          <Field label="Level">
            <select value={level} onChange={(e) => { setLevel(e.target.value); setDirty(true) }}>
              <option value="" disabled>Choose one</option>
              {LEVELS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </Field>
          {kind === 'movie' && (
            <label className="check">
              <input type="checkbox" checked={rights} onChange={(e) => { setRights(e.target.checked); setDirty(true) }} />
              <span>I can show this movie to my students: it’s ours, it’s free to use (public domain or an open license), or the school has a license for it.</span>
            </label>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          {sending !== null && <Progress text={sending < 1 ? 'Uploading the video' : 'Saving'} value={sending} />}
          <div className="row">
            <button className="btn" disabled={busy || !url || cards.length === 0} onClick={() => save(true)}>Publish</button>
            <button className="btn second" disabled={busy || !url || cards.length === 0} onClick={() => save(false)}>Save draft</button>
          </div>
        </section>
        <section className="card">
          <div className="head"><h2>Subtitle cards</h2>{cards.length > 0 && <span className="note">{cards.length}</span>}</div>
          {step && <>
            <Progress text={STEP[step[0]]} value={step[1]} />
            <p className="note">Keep this tab open{kind === 'movie' ? ' and the computer plugged in' : ''}. It can take about as long as the {kind}.</p>
            <button className="link" onClick={() => job.current.cancel()}>Stop</button>
          </>}
          {!step && cards.length === 0 && <p className="note">{url ? 'No cards yet.' : 'Choose a video and the cards appear here in English and Spanish.'}</p>}
          {!step && cards.length > 0 && <p className="note">Read the cards before you publish. Automatic subtitles can miss or change a word.</p>}
          <div className="edit-cards">
            {cards.slice(0, shown).map((c) => (
              <div className="edit-card" key={c.key}>
                <button className="link" onClick={() => play(c)} aria-label={`Play from ${clock(c.start)}`}>{clock(c.start)}</button>
                <input aria-label="English" value={c.en} maxLength={300} onChange={(e) => change(c.key, { en: e.target.value })} />
                <input aria-label="Spanish" lang="es" value={c.es} maxLength={300} onChange={(e) => change(c.key, { es: e.target.value })} />
                <button className="link danger" onClick={() => remove(c.key)} aria-label={`Delete the card at ${clock(c.start)}`}>Delete</button>
              </div>
            ))}
          </div>
          {cards.length > shown && <button className="btn second" onClick={() => setShown(shown + 200)}>Show more cards ({cards.length - shown} left)</button>}
          {!step && url && (
            <div className="row">
              <button className="btn second" onClick={add}>Add a card at this moment</button>
              {file && cards.length === 0 && <button className="btn" onClick={() => listen(file)}>Make the subtitles</button>}
            </div>
          )}
        </section>
      </div>
    </>
  )
}

const withKeys = (cards) => cards.map((c) => ({ ...c, key: crypto.randomUUID() }))

function Progress({ text, value }) {
  return (
    <div className="progress" role="status">
      <span>{text}…</span>
      <progress value={value} max={1} aria-label={text} />
    </div>
  )
}
