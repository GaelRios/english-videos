import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import VideoPlayer from '../components/VideoPlayer'
import { go, setNavGuard } from '../lib/router'
import { getFileUrl, getVideo, newId, saveFile, saveVideo, storageErrorMessage } from '../lib/db'
import { fmtTime, parseYouTubeId } from '../lib/youtube'
import Icon from '../components/Icon'

const EMPTY = {
  title: '', description: '', source: 'youtube', youtubeId: '', start: 0, end: 60,
  lines: [], vocab: [], published: true,
}
const MAX_MB = 200

export default function VideoEditor({ id }) {
  const playerRef = useRef(null)
  const [draft, setDraft] = useState(null)
  const [ytInput, setYtInput] = useState('')
  const [range, setRange] = useState({ start: '0', end: '60' })
  const [file, setFile] = useState(null)
  const [fileUrl, setFileUrl] = useState('')
  const [time, setTime] = useState(0)
  const [bulk, setBulk] = useState('')
  const [errors, setErrors] = useState([])
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [loadState, setLoadState] = useState('loading') // 'loading' | 'ok' | 'notfound' | mensaje de error

  // Cargar video existente o empezar uno nuevo
  useEffect(() => {
    let url = ''
    let cancelled = false
    ;(async () => {
      try {
        const v = id ? await getVideo(id) : null
        if (id && !v) { if (!cancelled) setLoadState('notfound'); return }
        const d = v ?? { ...EMPTY, id: newId(), createdAt: Date.now() }
        if (d.source === 'mp4') url = await getFileUrl(d.id)
        if (cancelled) return
        setDraft(d)
        setFileUrl(url)
        setYtInput(d.youtubeId ? `https://www.youtube.com/watch?v=${d.youtubeId}` : '')
        setRange({ start: String(d.start), end: String(d.end) })
        setLoadState('ok')
      } catch (err) {
        if (!cancelled) setLoadState(storageErrorMessage(err))
      }
    })()
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url) }
  }, [id])

  // Cambios sin guardar: pregunta antes de salir de la pantalla o cerrar la pestaña
  useEffect(() => {
    if (!dirty) return undefined
    setNavGuard(() => window.confirm('Tienes cambios sin guardar. ¿Salir sin guardar?'))
    const onUnload = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', onUnload)
    return () => { setNavGuard(null); window.removeEventListener('beforeunload', onUnload) }
  }, [dirty])

  const update = (patch) => { setDraft((d) => ({ ...d, ...patch })); setSaved(false); setDirty(true) }
  const onTime = useCallback((t) => setTime(t), [])

  const preview = useMemo(() => draft && ({
    source: draft.source,
    youtubeId: draft.youtubeId,
    mp4: fileUrl,
    start: draft.start,
    end: draft.end,
  }), [draft?.source, draft?.youtubeId, fileUrl, draft?.start, draft?.end])

  if (loadState === 'notfound') {
    return (
      <div className="page empty">
        <p className="empty-title">Este video no existe</p>
        <p>Puede que lo hayan borrado.</p>
        <button type="button" className="btn btn-yellow big" onClick={() => go('/profe')}>Volver a mis videos</button>
      </div>
    )
  }
  if (loadState !== 'ok' && loadState !== 'loading') {
    return (
      <div className="page empty" role="alert">
        <p className="empty-title">No se pudo abrir el editor</p>
        <p>{loadState}</p>
        <button type="button" className="btn btn-yellow big" onClick={() => window.location.reload()}>Intentar otra vez</button>
      </div>
    )
  }
  if (!draft) return <div className="page"><p className="empty">Cargando…</p></div>

  const hasVideo = draft.source === 'youtube' ? Boolean(draft.youtubeId) : Boolean(fileUrl)
  const nextUntimed = draft.lines.findIndex((l) => l.start == null)

  function applyRange() {
    const start = Math.max(0, Number(range.start) || 0)
    const end = Math.max(start + 1, Number(range.end) || start + 60)
    setRange({ start: String(start), end: String(end) })
    if (start !== draft.start || end !== draft.end) update({ start, end })
  }

  function pickFile(e) {
    const f = e.target.files?.[0]
    if (!f) return
    if (f.size > MAX_MB * 1024 * 1024) { setErrors([`El archivo pesa más de ${MAX_MB} MB.`]); return }
    if (fileUrl) URL.revokeObjectURL(fileUrl)
    setFile(f)
    setFileUrl(URL.createObjectURL(f))
    update({ source: 'mp4', title: draft.title || f.name.replace(/\.[^.]+$/, '') })
  }

  // ----- Subtítulos -----
  const setLine = (i, patch) => update({ lines: draft.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) })
  const removeLine = (i) => update({ lines: draft.lines.filter((_, j) => j !== i) })
  const addLine = () => update({ lines: [...draft.lines, { start: null, en: '', es: '' }] })
  const now = () => Math.round((playerRef.current?.getTime() ?? 0) * 10) / 10

  function addBulk() {
    const rows = bulk.split('\n').map((r) => r.trim()).filter(Boolean).map((r) => {
      const [en, es = ''] = r.split('|').map((s) => s.trim())
      return { start: null, en, es }
    })
    update({ lines: [...draft.lines, ...rows] })
    setBulk('')
  }

  function markNext() {
    if (nextUntimed < 0) return
    setLine(nextUntimed, { start: now() })
  }

  function seekTo(t) {
    playerRef.current?.seek(t)
    playerRef.current?.play()
  }

  // ----- Vocabulario -----
  const setWord = (i, patch) => update({ vocab: draft.vocab.map((w, j) => (j === i ? { ...w, ...patch } : w)) })
  const addWord = () => update({ vocab: [...draft.vocab, { word: '', meaning: '', emoji: '⭐' }] })
  const removeWord = (i) => update({ vocab: draft.vocab.filter((_, j) => j !== i) })

  async function save() {
    const errs = []
    if (!draft.title.trim()) errs.push('Escribe un título.')
    if (!hasVideo) errs.push(draft.source === 'youtube' ? 'Pega un enlace de YouTube válido.' : 'Sube un archivo de video.')
    const lines = draft.lines.filter((l) => l.en.trim())
    if (!lines.length) errs.push('Agrega al menos un subtítulo.')
    if (lines.some((l) => l.start == null)) errs.push('Hay subtítulos sin tiempo: usa "Marcar".')
    else if (new Set(lines.map((l) => l.start)).size < lines.length) errs.push('Dos frases tienen el mismo tiempo: márcalas mientras el video se reproduce.')
    if (lines.some((l) => l.start != null && (l.start < draft.start || l.start >= draft.end))) errs.push(`Hay frases fuera del minuto elegido (${draft.start}–${draft.end} s).`)
    setErrors(errs)
    if (errs.length) return

    // Ordena por tiempo y calcula dónde termina cada frase
    const sorted = [...lines].sort((a, b) => a.start - b.start)
    const timed = sorted.map((l, i) => ({
      start: l.start,
      end: i + 1 < sorted.length ? sorted[i + 1].start : draft.end,
      en: l.en.trim(),
      es: l.es.trim(),
    }))
    const vocab = draft.vocab.filter((w) => w.word.trim() && w.meaning.trim())
      .map((w) => ({ word: w.word.trim(), meaning: w.meaning.trim(), emoji: w.emoji.trim() || '⭐' }))

    setSaving(true)
    try {
      if (file) await saveFile(draft.id, file)
      const record = { ...draft, lines: timed, vocab, title: draft.title.trim() }
      await saveVideo(record)
      setDraft(record)
      setSaved(true)
      setDirty(false)
      if (!id) {
        setNavGuard(null) // ya está guardado: no preguntar al pasar a la pantalla de edición
        go(`/profe/editar/${draft.id}`)
      }
    } catch (err) {
      setErrors([`No se guardó: ${storageErrorMessage(err)}`])
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page editor">
      <div className="page-head">
        <button type="button" className="btn btn-white" onClick={() => go('/profe')}><Icon name="back" /> Mis videos</button>
        <h2 className="section-title"><span>{id ? 'Editar video' : 'Subir video'}</span></h2>
      </div>

      <div className="editor-grid">
        {/* Columna izquierda: video */}
        <div className="editor-col">
          <section className="panel-box">
            <h3>1. El video</h3>
            <div className="seg" role="radiogroup" aria-label="Origen del video">
              <button type="button" role="radio" aria-checked={draft.source === 'youtube'} className={draft.source === 'youtube' ? 'is-on' : ''} onClick={() => update({ source: 'youtube' })}><Icon name="link" /> Enlace de YouTube</button>
              <button type="button" role="radio" aria-checked={draft.source === 'mp4'} className={draft.source === 'mp4' ? 'is-on' : ''} onClick={() => update({ source: 'mp4' })}><Icon name="folder" /> Subir archivo</button>
            </div>

            {draft.source === 'youtube' ? (
              <label className="field">
                <span>Enlace del video</span>
                <input
                  value={ytInput}
                  onChange={(e) => { setYtInput(e.target.value); update({ youtubeId: parseYouTubeId(e.target.value) }) }}
                  placeholder="https://www.youtube.com/watch?v=…"
                  inputMode="url"
                />
                {ytInput && !draft.youtubeId && <small className="form-error">No reconozco ese enlace</small>}
              </label>
            ) : (
              <label className="field file-drop">
                <span>{file ? `${file.name}` : fileUrl ? 'Video guardado (puedes cambiarlo)' : 'Elige un video MP4'}</span>
                <input type="file" accept="video/mp4,video/webm,video/*" onChange={pickFile} />
                <small>Usa videos con permiso de uso. Máximo {MAX_MB} MB.</small>
              </label>
            )}

            <div className="row">
              <label className="field small">
                <span>Empieza (seg)</span>
                <input type="number" min="0" step="1" value={range.start} onChange={(e) => setRange((r) => ({ ...r, start: e.target.value }))} onBlur={applyRange} />
              </label>
              <label className="field small">
                <span>Termina (seg)</span>
                <input type="number" min="1" step="1" value={range.end} onChange={(e) => setRange((r) => ({ ...r, end: e.target.value }))} onBlur={applyRange} />
              </label>
            </div>
            {draft.end - draft.start > 60 && <p className="warn-text">Sugerencia: para niños, 1 minuto (60 s) es lo ideal.</p>}

            {hasVideo ? (
              <VideoPlayer key={`${draft.source}-${draft.youtubeId}-${fileUrl}`} ref={playerRef} video={preview} onTime={onTime} />
            ) : (
              <div className="video-placeholder">El video aparecerá aquí</div>
            )}
            {hasVideo && <p className="meta center"><Icon name="clock" size={18} /> Tiempo actual: <b>{fmtTime(time)}</b></p>}
          </section>

          <section className="panel-box">
            <h3>2. Datos</h3>
            <label className="field">
              <span>Título</span>
              <input value={draft.title} onChange={(e) => update({ title: e.target.value })} placeholder="Ej. Hulk y Thor contra los robots" maxLength={80} />
            </label>
            <label className="field">
              <span>Descripción corta (opcional)</span>
              <input value={draft.description} onChange={(e) => update({ description: e.target.value })} maxLength={120} />
            </label>
            <label className="check">
              <input type="checkbox" checked={draft.published} onChange={(e) => update({ published: e.target.checked })} />
              Visible para los alumnos
            </label>
          </section>
        </div>

        {/* Columna derecha: subtítulos y vocabulario */}
        <div className="editor-col">
          <section className="panel-box">
            <h3>3. Subtítulos</h3>
            <p className="meta">
              Pega las frases (una por línea, <code>inglés | español</code>). Luego reproduce el video y toca
              <b> Marcar</b> justo cuando empieza cada frase.
            </p>
            <textarea rows={4} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'Look! A big robot! | ¡Mira! ¡Un robot grande!\nHulk is very strong. | Hulk es muy fuerte.'} />
            <div className="row">
              <button type="button" className="btn btn-white" onClick={addBulk} disabled={!bulk.trim()}><Icon name="plus" /> Agregar frases</button>
              <button type="button" className="btn btn-red" onClick={markNext} disabled={nextUntimed < 0 || !hasVideo}>
                <Icon name="clock" /> Marcar {nextUntimed >= 0 ? `la frase ${nextUntimed + 1}` : ''}
              </button>
            </div>

            <ol className="line-list">
              {draft.lines.map((l, i) => (
                <li key={i} className={`line-row ${i === nextUntimed ? 'is-next' : ''}`}>
                  <div className="line-time">
                    <span className="card-num sm">{i + 1}</span>
                    <button type="button" className="time-chip" onClick={() => l.start != null && seekTo(l.start)} disabled={l.start == null} title="Ver desde aquí">
                      {l.start == null ? 'sin tiempo' : <><Icon name="play" size={14} /> {fmtTime(l.start)}</>}
                    </button>
                    <button type="button" className="mini" onClick={() => setLine(i, { start: now() })} disabled={!hasVideo} title="Usar el tiempo actual del video"><Icon name="clock" size={18} /></button>
                    <button type="button" className="mini" onClick={() => removeLine(i)} aria-label={`Borrar frase ${i + 1}`}><Icon name="trash" size={18} /></button>
                  </div>
                  <input value={l.en} onChange={(e) => setLine(i, { en: e.target.value })} placeholder="Frase en inglés" lang="en" aria-label={`Frase ${i + 1} en inglés`} />
                  <input value={l.es} onChange={(e) => setLine(i, { es: e.target.value })} placeholder="Traducción al español" aria-label={`Frase ${i + 1} en español`} />
                </li>
              ))}
            </ol>
            <button type="button" className="btn btn-white" onClick={addLine}><Icon name="plus" /> Una frase</button>
          </section>

          <section className="panel-box">
            <h3>4. Palabras para el juego</h3>
            <p className="meta">El juego usa estas palabras y también las frases de los subtítulos.</p>
            <ul className="vocab-edit">
              {draft.vocab.map((w, i) => (
                <li key={i}>
                  <input className="emoji-input" value={w.emoji} onChange={(e) => setWord(i, { emoji: e.target.value })} aria-label="Emoji" maxLength={12} />
                  <input value={w.word} onChange={(e) => setWord(i, { word: e.target.value })} placeholder="inglés" lang="en" aria-label="Palabra en inglés" />
                  <input value={w.meaning} onChange={(e) => setWord(i, { meaning: e.target.value })} placeholder="español" aria-label="Significado en español" />
                  <button type="button" className="mini" onClick={() => removeWord(i)} aria-label="Borrar palabra"><Icon name="trash" size={18} /></button>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-white" onClick={addWord}><Icon name="plus" /> Palabra</button>
          </section>
        </div>
      </div>

      <div className="save-bar">
        {errors.length > 0 && <ul className="form-error">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        {saved && <p className="ok-text"><Icon name="check" size={18} /> Guardado</p>}
        <button type="button" className="btn btn-red big" onClick={save} disabled={saving}><Icon name="save" /> {saving ? 'Guardando…' : 'Guardar video'}</button>
      </div>
    </div>
  )
}
