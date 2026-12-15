import { useCallback, useEffect, useRef, useState } from 'react'
import VideoPlayer from '../components/VideoPlayer'
import SubtitleCards from '../components/SubtitleCards'
import Controls from '../components/Controls'
import Game from '../components/Game'
import { go } from '../lib/router'
import { getFileUrl, getVideo, storageErrorMessage } from '../lib/db'
import Icon from '../components/Icon'

// preview = el profe revisando el video desde su panel (puede ver videos ocultos)
export default function Watch({ id, preview = false }) {
  const playerRef = useRef(null)
  const [video, setVideo] = useState(undefined)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [tab, setTab] = useState('video') // 'video' | 'game'
  const [gameOpened, setGameOpened] = useState(false)
  const [time, setTime] = useState(0)
  const [started, setStarted] = useState(false)
  const [ended, setEnded] = useState(false)
  const [showSpanish, setShowSpanish] = useState(true)
  const [rate, setRate] = useState(1)
  const [loopIndex, setLoopIndex] = useState(-1)

  useEffect(() => {
    let url = ''
    let cancelled = false
    setLoadError('')
    ;(async () => {
      try {
        const v = await getVideo(id)
        // Un video oculto solo lo puede ver el profe desde su panel
        const visible = v && (v.published || preview)
        if (visible && v.source === 'mp4') url = await getFileUrl(v.id)
        if (!cancelled) setVideo(visible ? { ...v, mp4: url } : null)
      } catch (err) {
        if (!cancelled) setLoadError(storageErrorMessage(err))
      }
    })()
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url) }
  }, [id, preview, attempt])

  const backTo = preview ? '/profe' : '/videos'

  const onTime = useCallback((t) => setTime(t), [])
  const onPlaying = useCallback((p) => { if (p) setStarted(true) }, [])

  const lines = video?.lines ?? []
  const activeIndex = started ? lines.findIndex((l) => time >= l.start && time < l.end) : -1
  const current = lines[activeIndex]

  useEffect(() => {
    if (video && started && loopIndex < 0 && time >= video.end - 0.3) setEnded(true)
  }, [time, started, video, loopIndex])

  useEffect(() => {
    if (loopIndex < 0) return
    const l = lines[loopIndex]
    if (l && time >= l.end - 0.1) { playerRef.current?.seek(l.start); setLoopIndex(-1) }
  }, [time, loopIndex, lines])

  if (loadError) {
    return (
      <div className="page empty" role="alert">
        <p className="empty-title">No se pudo abrir el video</p>
        <p>{loadError}</p>
        <button type="button" className="btn btn-yellow big" onClick={() => setAttempt((a) => a + 1)}>Intentar otra vez</button>
      </div>
    )
  }
  if (video === undefined) return <div className="page"><p className="empty">Cargando…</p></div>
  if (video === null) {
    return (
      <div className="page empty">
        <p className="empty-title">Este video no está disponible</p>
        <p>Puede que lo hayan quitado o que todavía no esté publicado.</p>
        <button type="button" className="btn btn-yellow big" onClick={() => go(backTo)}>{preview ? 'Volver a mis videos' : 'Ver todos los videos'}</button>
      </div>
    )
  }

  const progress = Math.min(100, Math.max(0, ((time - video.start) / (video.end - video.start)) * 100))

  function goTo(line) {
    setEnded(false)
    playerRef.current?.seek(line.start)
    playerRef.current?.play()
  }
  function replay() {
    setEnded(false)
    openTab('video')
    playerRef.current?.seek(video.start)
    playerRef.current?.play()
  }
  function openTab(t) {
    if (t === 'game') { playerRef.current?.pause(); setGameOpened(true) }
    setTab(t)
  }

  return (
    <div className="page">
      <div className="watch-head">
        <button type="button" className="btn btn-white" onClick={() => go(backTo)} aria-label="Volver"><Icon name="back" /></button>
        <h2 className="watch-title">{video.title}</h2>
      </div>

      <div className="layout">
        <section className="stage">
          <div className="sticker" aria-hidden="true">WATCH!</div>
          <VideoPlayer ref={playerRef} video={video} onTime={onTime} onPlayingChange={onPlaying}>
            {ended && (
              <div className="end-screen" role="dialog" aria-label="Terminó el video">
                <div>
                  <p className="end-pow">¡BOOM!</p>
                  <h2>¡Terminaste el video!</h2>
                  <div className="end-actions">
                    {tab !== 'game' && <button type="button" className="btn btn-yellow big" onClick={() => openTab('game')}><Icon name="game" /> ¡A jugar!</button>}
                    <button type="button" className="btn btn-white big" onClick={replay}><Icon name="again" /> Otra vez</button>
                  </div>
                </div>
              </div>
            )}
          </VideoPlayer>
          <div className="progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>

          {tab === 'video' && (
            <>
              <div className="bubble" aria-live="polite">
                {current ? (
                  <div key={activeIndex} className="bubble-in">
                    <p className="bubble-en" lang="en">{current.en}</p>
                    {showSpanish && <p className="bubble-es" lang="es">{current.es}</p>}
                  </div>
                ) : (
                  <p className="bubble-wait"><Icon name="play" size={18} /> Dale <b>play</b> al video para empezar</p>
                )}
              </div>
              <Controls
                showSpanish={showSpanish}
                onToggleSpanish={() => setShowSpanish((v) => !v)}
                rate={rate}
                onRate={(r) => { setRate(r); playerRef.current?.setRate(r) }}
              />
            </>
          )}
        </section>

        <section className="panel">
          <nav className="tabs" aria-label="Secciones">
            <button type="button" className={`tab ${tab === 'video' ? 'is-on' : ''}`} onClick={() => openTab('video')}><Icon name="chat" /> Subtítulos</button>
            <button type="button" className={`tab ${tab === 'game' ? 'is-on' : ''}`} onClick={() => openTab('game')}><Icon name="game" /> Juego</button>
          </nav>
          {tab === 'video' && (
            <SubtitleCards
              lines={lines}
              activeIndex={activeIndex}
              showSpanish={showSpanish}
              onSelect={goTo}
              onRepeat={(l) => { goTo(l); setLoopIndex(lines.indexOf(l)) }}
            />
          )}
          {/* El juego queda guardado al cambiar de pestaña: no se pierde el avance */}
          {gameOpened && (
            <div hidden={tab !== 'game'}>
              <Game video={video} active={tab === 'game'} onBack={() => setTab('video')} />
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
