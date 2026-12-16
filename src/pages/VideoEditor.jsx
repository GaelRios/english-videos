import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import VideoPlayer from '../components/VideoPlayer'
import { go, setNavGuard } from '../lib/router'
import { getFileUrl, getVideo, newId, saveFile, saveVideo, storageErrorMessage } from '../lib/db'
import { fmtTime, parseYouTubeId } from '../lib/youtube'
import { buildLines, importantWords, parseTranscript } from '../lib/transcript'
import Icon from '../components/Icon'

const EMPTY = {
  title: '', description: '', source: 'youtube', youtubeId: '', start: 0, end: 60,
  lines: [], vocab: [], published: true, transcriptEn: '', transcriptEs: '',
}
const MAX_MB = 50 // límite del plan gratis de Supabase

export default function VideoEditor({ id }) {
  const playerRef = useRef(null)
  const pasted = useRef(false)
  const [draft, setDraft] = useState(null)
  const [ytInput, setYtInput] = useState('')
  const [range, setRange] = useState({ start: '0', end: '60' })
  const [file, setFile] = useState(null)
  const [fileUrl, setFileUrl] = useState('')
  const [time, setTime] = useState(0)
  const [importInfo, setImportInfo] = useState(null) // { ok, text }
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
        if (d.source === 'mp4') url = getFileUrl(d)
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
    return () => { cancelled = true }
  }, [id])

  // Cambios sin guardar: pregunta antes de salir de la pantalla o cerrar la pestaña
  useEffect(() => {
    if (!dirty) return undefined
    setNavGuard(() => window.confirm('You have unsaved changes. Leave without saving?'))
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
        <p className="empty-title">This video doesn’t exist</p>
        <p>It may have been deleted.</p>
        <button type="button" className="btn btn-yellow big" onClick={() => go('/profe')}>Back to my videos</button>
      </div>
    )
  }
  if (loadState !== 'ok' && loadState !== 'loading') {
    return (
      <div className="page empty" role="alert">
        <p className="empty-title">We couldn’t open the editor</p>
        <p>{loadState}</p>
        <button type="button" className="btn btn-yellow big" onClick={() => window.location.reload()}>Try again</button>
      </div>
    )
  }
  if (!draft) return <div className="page"><p className="empty">Loading…</p></div>

  const hasVideo = draft.source === 'youtube' ? Boolean(draft.youtubeId) : Boolean(fileUrl)
  const missingEs = draft.lines.filter((l) => l.en.trim() && !l.es.trim()).length
  const suggestions = importantWords(draft.lines, 12)
    .filter((w) => !draft.vocab.some((v) => v.word.trim().toLowerCase() === w))

  function applyRange() {
    const start = Math.max(0, Number(range.start) || 0)
    const end = Math.max(start + 1, Number(range.end) || start + 60)
    setRange({ start: String(start), end: String(end) })
    if (start === draft.start && end === draft.end) return
    // Si ya hay transcripción, las tarjetas se vuelven a sacar del nuevo tramo
    if (draft.transcriptEn?.trim()) readTranscript({ start, end })
    else update({ start, end })
  }

  // ----- Subtítulos del video -----
  function readTranscript(patch = {}) {
    const d = { ...draft, ...patch }
    const en = parseTranscript(d.transcriptEn)
    const es = parseTranscript(d.transcriptEs)
    if (!en.length) {
      update(patch)
      setImportInfo({ ok: false, text: 'No subtitles found in what you pasted. On YouTube, first open “Show transcript” (below the video, under …more), then copy with Ctrl+A and Ctrl+C.' })
      return
    }
    const lines = buildLines(en, es, d.start, d.end)
    update({ ...patch, lines })
    if (!lines.length) {
      setImportInfo({ ok: false, text: `The transcript goes from ${fmtTime(en[0].start)} to ${fmtTime(en[en.length - 1].start)}, but no sentence is between ${fmtTime(d.start)} and ${fmtTime(d.end)}. Change "Start" and "End".` })
      return
    }
    const sinEs = lines.filter((l) => !l.es).length
    setImportInfo({
      ok: true,
      text: `Done: ${lines.length} cards with the video’s subtitles` +
        (es.length ? (sinEs ? ` (${sinEs} without Spanish at that point of the video).` : ', in English and Spanish.') : '. No Spanish yet: paste the Spanish transcript if the video has one.'),
    })
  }

  // Al pegar o subir un archivo, las tarjetas se crean solas (no hace falta tocar "Crear tarjetas")
  function onTranscript(key, value, force = false) {
    const auto = force || pasted.current
    pasted.current = false
    const hasEnglish = key === 'transcriptEn' ? value.trim() : draft.transcriptEn?.trim()
    if (auto && hasEnglish) readTranscript({ [key]: value })
    else update({ [key]: value })
  }

  function loadFile(key) {
    return async (e) => {
      const f = e.target.files?.[0]
      e.target.value = ''
      if (!f) return
      if (f.size > 2 * 1024 * 1024) { setImportInfo({ ok: false, text: 'That file is too big to be a subtitle file.' }); return }
      onTranscript(key, await f.text(), true)
    }
  }

  function pickFile(e) {
    const f = e.target.files?.[0]
    if (!f) return
    if (f.size > MAX_MB * 1024 * 1024) { setErrors([`The file is bigger than ${MAX_MB} MB.`]); return }
    if (fileUrl.startsWith('blob:')) URL.revokeObjectURL(fileUrl)
    setFile(f)
    setFileUrl(URL.createObjectURL(f))
    update({ source: 'mp4', title: draft.title || f.name.replace(/\.[^.]+$/, '') })
  }

  // ----- Subtítulos -----
  const setLine = (i, patch) => update({ lines: draft.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) })
  const removeLine = (i) => update({ lines: draft.lines.filter((_, j) => j !== i) })

  function seekTo(t) {
    playerRef.current?.seek(t)
    playerRef.current?.play()
  }

  // ----- Vocabulario -----
  const setWord = (i, patch) => update({ vocab: draft.vocab.map((w, j) => (j === i ? { ...w, ...patch } : w)) })
  const addWord = (word = '') => update({ vocab: [...draft.vocab, { word, meaning: '', emoji: '⭐' }] })
  const removeWord = (i) => update({ vocab: draft.vocab.filter((_, j) => j !== i) })

  async function save() {
    const errs = []
    if (!draft.title.trim()) errs.push('Write a title.')
    if (!hasVideo) errs.push(draft.source === 'youtube' ? 'Paste a valid YouTube link.' : 'Upload a video file.')
    const lines = draft.lines.filter((l) => l.en.trim())
    if (!lines.length) errs.push('Paste the video’s transcript and tap "Make cards".')
    if (lines.some((l) => l.start == null)) errs.push('Some subtitles have no time.')
    else if (new Set(lines.map((l) => l.start)).size < lines.length) errs.push('Two sentences have the same time: delete one.')
    if (draft.end - draft.start > 300) errs.push('The video can be 5 minutes long at most (300 s). Change "Start" and "End".')
    if (lines.some((l) => l.start != null && (l.start < draft.start || l.start >= draft.end))) errs.push(`Some sentences are outside the chosen part (${draft.start}–${draft.end} s).`)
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
      const filePath = draft.source === 'mp4' && file ? await saveFile(draft.id, file) : draft.filePath
      const record = { ...draft, filePath, lines: timed, vocab, title: draft.title.trim(), description: draft.description.trim() }
      await saveVideo(record)
      setDraft(record)
      setFile(null)
      setSaved(true)
      setDirty(false)
      if (!id) {
        setNavGuard(null) // ya está guardado: no preguntar al pasar a la pantalla de edición
        go(`/profe/editar/${draft.id}`)
      }
    } catch (err) {
      setErrors([`Not saved: ${storageErrorMessage(err)}`])
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page editor">
      <div className="page-head">
        <button type="button" className="btn btn-white" onClick={() => go('/profe')}><Icon name="back" /> My videos</button>
        <h2 className="section-title"><span>{id ? 'Edit video' : 'Add a video'}</span></h2>
      </div>

      <div className="editor-grid">
        {/* Columna izquierda: video */}
        <div className="editor-col">
          <section className="panel-box">
            <h3>1. The video</h3>
            <div className="seg" role="radiogroup" aria-label="Video source">
              <button type="button" role="radio" aria-checked={draft.source === 'youtube'} className={draft.source === 'youtube' ? 'is-on' : ''} onClick={() => update({ source: 'youtube' })}><Icon name="link" /> YouTube link</button>
              <button type="button" role="radio" aria-checked={draft.source === 'mp4'} className={draft.source === 'mp4' ? 'is-on' : ''} onClick={() => update({ source: 'mp4' })}><Icon name="folder" /> Upload a file</button>
            </div>

            {draft.source === 'youtube' ? (
              <label className="field">
                <span>Video link</span>
                <input
                  value={ytInput}
                  onChange={(e) => { setYtInput(e.target.value); update({ youtubeId: parseYouTubeId(e.target.value) }) }}
                  placeholder="https://www.youtube.com/watch?v=…"
                  inputMode="url"
                />
                {ytInput && !draft.youtubeId && <small className="form-error">That link doesn’t look right</small>}
              </label>
            ) : (
              <label className="field file-drop">
                <span>{file ? `${file.name}` : fileUrl ? 'Saved video (you can change it)' : 'Choose an MP4 video'}</span>
                <input type="file" accept="video/mp4,video/webm,video/*" onChange={pickFile} />
                <small>Only use videos you have permission to use. Max {MAX_MB} MB.</small>
              </label>
            )}

            <div className="row">
              <label className="field small">
                <span>Start (sec)</span>
                <input type="number" min="0" step="1" value={range.start} onChange={(e) => setRange((r) => ({ ...r, start: e.target.value }))} onBlur={applyRange} />
              </label>
              <label className="field small">
                <span>End (sec)</span>
                <input type="number" min="1" step="1" value={range.end} onChange={(e) => setRange((r) => ({ ...r, end: e.target.value }))} onBlur={applyRange} />
              </label>
            </div>
            {draft.end - draft.start > 60 && <p className="warn-text">Tip: for kids, 1 minute (60 s) is best.</p>}

            {hasVideo ? (
              <VideoPlayer key={`${draft.source}-${draft.youtubeId}-${fileUrl}`} ref={playerRef} video={preview} onTime={onTime} />
            ) : (
              <div className="video-placeholder">The video will appear here</div>
            )}
            {hasVideo && <p className="meta center"><Icon name="clock" size={18} /> Current time: <b>{fmtTime(time)}</b></p>}
          </section>

          <section className="panel-box">
            <h3>2. Details</h3>
            <label className="field">
              <span>Title</span>
              <input value={draft.title} onChange={(e) => update({ title: e.target.value })} placeholder="e.g. The lost puppy" maxLength={80} />
            </label>
            <label className="field">
              <span>Short description (optional)</span>
              <input value={draft.description} onChange={(e) => update({ description: e.target.value })} maxLength={120} />
            </label>
            <label className="check">
              <input type="checkbox" checked={draft.published} onChange={(e) => update({ published: e.target.checked })} />
              Visible to students
            </label>
          </section>
        </div>

        {/* Columna derecha: subtítulos y vocabulario */}
        <div className="editor-col">
          <section className="panel-box">
            <h3>3. Video subtitles</h3>
            <p className="meta">The cards come from the video’s real subtitles, with the same times.</p>
            {draft.source === 'youtube' ? (
              <ol className="howto">
                <li>Open the video on YouTube on a computer.</li>
                <li>Below the video, click <b>…more</b> and then <b>Show transcript</b>.</li>
                <li>Click anywhere on the page and press <kbd>Ctrl</kbd> + <kbd>A</kbd>, then <kbd>Ctrl</kbd> + <kbd>C</kbd> to copy everything.</li>
                <li>Paste it below in <b>English</b> with <kbd>Ctrl</kbd> + <kbd>V</kbd>. The app keeps only the subtitles and ignores the rest of the page.</li>
                <li>If the video has Spanish subtitles, switch the transcript language to <b>Spanish</b> and repeat in <b>Spanish</b>.</li>
              </ol>
            ) : (
              <p className="meta">Upload or paste the video’s subtitle file (<code>.srt</code> or <code>.vtt</code>) in English and, if you have it, in Spanish.</p>
            )}

            <div className="field">
              <span>English <small className="file-link">or <label>upload a file<input type="file" accept=".srt,.vtt,.txt,text/vtt" onChange={loadFile('transcriptEn')} /></label></small></span>
              <textarea rows={4} lang="en" aria-label="English transcript" value={draft.transcriptEn ?? ''} onChange={(e) => onTranscript('transcriptEn', e.target.value)} onPaste={() => { pasted.current = true }} placeholder={'0:00\nfirst sentence of the video\n0:03\nsecond sentence…'} />
            </div>
            <div className="field">
              <span>Spanish (optional) <small className="file-link">or <label>upload a file<input type="file" accept=".srt,.vtt,.txt,text/vtt" onChange={loadFile('transcriptEs')} /></label></small></span>
              <textarea rows={3} aria-label="Spanish transcript" value={draft.transcriptEs ?? ''} onChange={(e) => onTranscript('transcriptEs', e.target.value)} onPaste={() => { pasted.current = true }} placeholder={'0:00\nthe same transcript, in Spanish'} />
            </div>
            <button type="button" className="btn btn-red" onClick={() => readTranscript()} disabled={!draft.transcriptEn?.trim()}>
              <Icon name="chat" /> Make cards
            </button>
            {importInfo && <p className={importInfo.ok ? 'ok-text' : 'form-error'} role="status">{importInfo.text}</p>}
            {!importInfo && missingEs > 0 && draft.lines.length > 0 && (
              <p className="warn-text">{missingEs} of {draft.lines.length} cards have no Spanish.</p>
            )}

            {draft.lines.length > 0 && (
              <>
                <p className="meta">Tap the time to watch that part. You can fix typos in the subtitles.</p>
                <ol className="line-list">
                  {draft.lines.map((l, i) => (
                    <li key={i} className="line-row">
                      <div className="line-time">
                        <span className="card-num sm">{i + 1}</span>
                        <button type="button" className="time-chip" onClick={() => seekTo(l.start)} disabled={!hasVideo} title="Watch from here">
                          <Icon name="play" size={14} /> {fmtTime(l.start)}
                        </button>
                        <button type="button" className="mini" onClick={() => removeLine(i)} aria-label={`Remove sentence ${i + 1}`}><Icon name="trash" size={18} /></button>
                      </div>
                      <input value={l.en} onChange={(e) => setLine(i, { en: e.target.value })} lang="en" aria-label={`Sentence ${i + 1} in English`} />
                      <input value={l.es} onChange={(e) => setLine(i, { es: e.target.value })} placeholder="(no Spanish in the video)" aria-label={`Sentence ${i + 1} in Spanish`} />
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>

          <section className="panel-box">
            <h3>4. Words for the game</h3>
            <p className="meta">
              The game already uses the video’s sentences and key words. If you add the meaning of a word,
              the game also asks "What does it mean?".
            </p>
            {suggestions.length > 0 && (
              <div className="suggest">
                <span className="meta">Key words from the video (tap to add):</span>
                <div className="chips">
                  {suggestions.map((w) => (
                    <button key={w} type="button" className="chip" lang="en" onClick={() => addWord(w)}><Icon name="plus" size={14} /> {w}</button>
                  ))}
                </div>
              </div>
            )}
            <ul className="vocab-edit">
              {draft.vocab.map((w, i) => (
                <li key={i}>
                  <input className="emoji-input" value={w.emoji} onChange={(e) => setWord(i, { emoji: e.target.value })} aria-label="Emoji" maxLength={12} />
                  <input value={w.word} onChange={(e) => setWord(i, { word: e.target.value })} placeholder="English" lang="en" aria-label="English word" />
                  <input value={w.meaning} onChange={(e) => setWord(i, { meaning: e.target.value })} placeholder="Spanish" aria-label="Meaning in Spanish" />
                  <button type="button" className="mini" onClick={() => removeWord(i)} aria-label="Delete word"><Icon name="trash" size={18} /></button>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-white" onClick={() => addWord()}><Icon name="plus" /> Word</button>
          </section>
        </div>
      </div>

      <div className="save-bar">
        {errors.length > 0 && <ul className="form-error">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        {saved && <p className="ok-text"><Icon name="check" size={18} /> Saved</p>}
        <button type="button" className="btn btn-red big" onClick={save} disabled={saving}><Icon name="save" /> {saving ? 'Saving…' : 'Save video'}</button>
      </div>
    </div>
  )
}
