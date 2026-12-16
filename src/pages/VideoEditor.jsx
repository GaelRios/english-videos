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
      setImportInfo({ ok: false, text: 'No encontré subtítulos en lo que pegaste. En YouTube abre primero «Mostrar transcripción» (debajo del video, en …más) y después copia con Ctrl+A y Ctrl+C.' })
      return
    }
    const lines = buildLines(en, es, d.start, d.end)
    update({ ...patch, lines })
    if (!lines.length) {
      setImportInfo({ ok: false, text: `La transcripción va de ${fmtTime(en[0].start)} a ${fmtTime(en[en.length - 1].start)}, pero ninguna frase cae entre ${fmtTime(d.start)} y ${fmtTime(d.end)}. Cambia "Empieza" y "Termina".` })
      return
    }
    const sinEs = lines.filter((l) => !l.es).length
    setImportInfo({
      ok: true,
      text: `Listo: ${lines.length} tarjetas con los subtítulos del video` +
        (es.length ? (sinEs ? ` (${sinEs} sin español en ese momento del video).` : ', en inglés y español.') : '. Falta el español: pega la transcripción en español si el video la tiene.'),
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
      if (f.size > 2 * 1024 * 1024) { setImportInfo({ ok: false, text: 'Ese archivo es muy grande para ser de subtítulos.' }); return }
      onTranscript(key, await f.text(), true)
    }
  }

  function pickFile(e) {
    const f = e.target.files?.[0]
    if (!f) return
    if (f.size > MAX_MB * 1024 * 1024) { setErrors([`El archivo pesa más de ${MAX_MB} MB.`]); return }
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
    if (!draft.title.trim()) errs.push('Escribe un título.')
    if (!hasVideo) errs.push(draft.source === 'youtube' ? 'Pega un enlace de YouTube válido.' : 'Sube un archivo de video.')
    const lines = draft.lines.filter((l) => l.en.trim())
    if (!lines.length) errs.push('Pega la transcripción del video y toca "Crear tarjetas".')
    if (lines.some((l) => l.start == null)) errs.push('Hay subtítulos sin tiempo.')
    else if (new Set(lines.map((l) => l.start)).size < lines.length) errs.push('Dos frases tienen el mismo tiempo: borra una.')
    if (draft.end - draft.start > 300) errs.push('El video puede durar máximo 5 minutos (300 s). Cambia "Empieza" y "Termina".')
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
            <h3>3. Subtítulos del video</h3>
            <p className="meta">Las tarjetas salen de los subtítulos reales del video, con sus mismos tiempos.</p>
            {draft.source === 'youtube' ? (
              <ol className="howto">
                <li>Abre el video en YouTube desde una computadora.</li>
                <li>Debajo del video toca <b>…más</b> y luego <b>Mostrar transcripción</b>.</li>
                <li>Haz clic en cualquier parte de la página y pulsa <kbd>Ctrl</kbd> + <kbd>A</kbd> y luego <kbd>Ctrl</kbd> + <kbd>C</kbd> para copiar todo.</li>
                <li>Pégalo aquí abajo en <b>Inglés</b> con <kbd>Ctrl</kbd> + <kbd>V</kbd>. La app toma solo los subtítulos y deja fuera el resto de la página.</li>
                <li>Si el video tiene subtítulos en español, cambia el idioma del panel a <b>Español</b> y repite en <b>Español</b>.</li>
              </ol>
            ) : (
              <p className="meta">Sube o pega el archivo de subtítulos del video (<code>.srt</code> o <code>.vtt</code>) en inglés y, si lo tienes, en español.</p>
            )}

            <div className="field">
              <span>Inglés <small className="file-link">o <label>sube un archivo<input type="file" accept=".srt,.vtt,.txt,text/vtt" onChange={loadFile('transcriptEn')} /></label></small></span>
              <textarea rows={4} lang="en" aria-label="Transcripción en inglés" value={draft.transcriptEn ?? ''} onChange={(e) => onTranscript('transcriptEn', e.target.value)} onPaste={() => { pasted.current = true }} placeholder={'0:00\nprimera frase del video\n0:03\nsegunda frase…'} />
            </div>
            <div className="field">
              <span>Español (opcional) <small className="file-link">o <label>sube un archivo<input type="file" accept=".srt,.vtt,.txt,text/vtt" onChange={loadFile('transcriptEs')} /></label></small></span>
              <textarea rows={3} aria-label="Transcripción en español" value={draft.transcriptEs ?? ''} onChange={(e) => onTranscript('transcriptEs', e.target.value)} onPaste={() => { pasted.current = true }} placeholder={'0:00\nla misma transcripción, en español'} />
            </div>
            <button type="button" className="btn btn-red" onClick={() => readTranscript()} disabled={!draft.transcriptEn?.trim()}>
              <Icon name="chat" /> Crear tarjetas
            </button>
            {importInfo && <p className={importInfo.ok ? 'ok-text' : 'form-error'} role="status">{importInfo.text}</p>}
            {!importInfo && missingEs > 0 && draft.lines.length > 0 && (
              <p className="warn-text">{missingEs} de {draft.lines.length} tarjetas no tienen español.</p>
            )}

            {draft.lines.length > 0 && (
              <>
                <p className="meta">Toca el tiempo para ver esa parte. Puedes corregir errores de escritura del subtítulo.</p>
                <ol className="line-list">
                  {draft.lines.map((l, i) => (
                    <li key={i} className="line-row">
                      <div className="line-time">
                        <span className="card-num sm">{i + 1}</span>
                        <button type="button" className="time-chip" onClick={() => seekTo(l.start)} disabled={!hasVideo} title="Ver desde aquí">
                          <Icon name="play" size={14} /> {fmtTime(l.start)}
                        </button>
                        <button type="button" className="mini" onClick={() => removeLine(i)} aria-label={`Quitar frase ${i + 1}`}><Icon name="trash" size={18} /></button>
                      </div>
                      <input value={l.en} onChange={(e) => setLine(i, { en: e.target.value })} lang="en" aria-label={`Frase ${i + 1} en inglés`} />
                      <input value={l.es} onChange={(e) => setLine(i, { es: e.target.value })} placeholder="(sin español en el video)" aria-label={`Frase ${i + 1} en español`} />
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>

          <section className="panel-box">
            <h3>4. Palabras para el juego</h3>
            <p className="meta">
              El juego ya usa las frases y las palabras importantes del video. Si agregas el significado de una palabra,
              el juego también pregunta "¿Qué significa?".
            </p>
            {suggestions.length > 0 && (
              <div className="suggest">
                <span className="meta">Palabras importantes del video (toca para agregar):</span>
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
                  <input value={w.word} onChange={(e) => setWord(i, { word: e.target.value })} placeholder="inglés" lang="en" aria-label="Palabra en inglés" />
                  <input value={w.meaning} onChange={(e) => setWord(i, { meaning: e.target.value })} placeholder="español" aria-label="Significado en español" />
                  <button type="button" className="mini" onClick={() => removeWord(i)} aria-label="Borrar palabra"><Icon name="trash" size={18} /></button>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-white" onClick={() => addWord()}><Icon name="plus" /> Palabra</button>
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
