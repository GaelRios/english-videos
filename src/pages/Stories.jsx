import { useEffect, useRef, useState } from 'react'
import { cardAt, wordAt } from '../lib/cards.js'


// Tarjetas como historias: una frase a la vez, en inglés y español, que avanzan hacia la derecha.
// Cada palabra se ilumina cuando se dice. "Auto play" deja correr el video y las tarjetas lo siguen (películas).
export default function Stories({ url, cards, startAuto = false, saveKey }) {
  const video = useRef(null)
  const touch = useRef(null)
  const stopAt = useRef(null) // fin de la frase cuando se repite una sola
  // Vuelve a la tarjeta donde se quedó (se guarda solo en este dispositivo)
  const first = Math.min(cards.length - 1, Math.max(0, Number(saveKey && localStorage.getItem(saveKey)) || 0))
  const current = useRef(first)
  const [at, setAtState] = useState(first)
  const [word, setWord] = useState(-1)
  const [move, setMove] = useState('next')
  const [auto, setAuto] = useState(startAuto)
  const [spanish, setSpanish] = useState(true)
  const [slow, setSlow] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)

  const setAt = (i) => {
    if (i === current.current) return
    setMove(i > current.current ? 'next' : 'back')
    current.current = i
    setAtState(i)
    if (saveKey) localStorage.setItem(saveKey, String(i))
  }

  // Con cada cuadro: corta al final de la frase, cambia de tarjeta en "Auto play" e ilumina la palabra
  useEffect(() => {
    if (!playing) return
    let frame
    const tick = () => {
      const t = video.current.currentTime
      if (stopAt.current !== null && t >= stopAt.current) {
        video.current.pause()
        stopAt.current = null
        setWord(-1)
      } else {
        if (auto) {
          const now = cardAt(cards, t)
          if (now >= 0) setAt(now)
        }
        const card = cards[current.current]
        setWord(t >= card.start - 0.05 && t <= card.end + 0.3 ? wordAt(card, t) : -1)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, auto, cards])

  useEffect(() => { if (video.current) video.current.playbackRate = slow ? 0.75 : 1 }, [slow])

  function playLine(i = current.current) {
    const v = video.current
    v.currentTime = cards[i].start
    stopAt.current = auto ? null : cards[i].end + 0.25
    v.play().catch(() => {})
  }
  function go(i) {
    if (i < 0 || i >= cards.length) return
    setAt(i)
    setWord(-1)
    if (auto) video.current.currentTime = cards[i].start
    else playLine(i)
  }
  function toggleAuto() {
    const next = !auto
    setAuto(next)
    stopAt.current = null
    if (next) { video.current.currentTime = cards[at].start; video.current.play().catch(() => {}) } else video.current.pause()
  }
  const toggle = () => (playing ? video.current.pause() : playLine())

  function onPointerDown(e) { touch.current = { x: e.clientX, y: e.clientY } }
  function onPointerUp(e) {
    const start = touch.current
    touch.current = null
    if (!start) return
    const dx = e.clientX - start.x
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - start.y)) return go(dx < 0 ? at + 1 : at - 1)
    const box = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width
    if (x > 0.75) go(at + 1)
    else if (x < 0.25) go(at - 1)
    else playLine()
  }
  function onKey(e) {
    if (e.target.closest('button')) return
    if (e.key === 'ArrowRight') { e.preventDefault(); go(at + 1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(at - 1) }
  }

  const card = cards[at]
  const many = cards.length > 40
  return (
    <div className="stories" onKeyDown={onKey}>
      <div className="segs" aria-hidden="true">
        {many
          ? <span className="seg"><i style={{ width: `${((at + 1) / cards.length) * 100}%` }} /></span>
          : cards.map((_, i) => <span key={i} className="seg"><i style={{ width: i <= at ? '100%' : '0%' }} /></span>)}
      </div>
      <div className="screen">
        <video
          ref={video} src={url} onLoadedMetadata={(e) => { e.currentTarget.currentTime = cards[current.current].start }} playsInline controlsList="nodownload noplaybackrate" disablePictureInPicture
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setFailed(true)} onClick={toggle}
        />
        <span className="count">{at + 1}/{cards.length}</span>
      </div>
      {failed && <p className="error" role="alert">This video doesn’t play on this device.</p>}

      <div className="story-stage" tabIndex={0} aria-label="Cards. Use the arrow keys to move." onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        <article key={at} className={`story ${move}`} aria-live="polite">
          <p className="en">
            {card.en.split(' ').map((w, i) => <span key={i} className={i === word ? 'said now' : i < word ? 'said' : undefined}>{w} </span>)}
          </p>
          {spanish && <p className="es" lang="es">{card.es}</p>}
        </article>
      </div>

      <div className="story-controls">
        <button className="round" onClick={() => go(at - 1)} disabled={at === 0} aria-label="Previous card">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button className="round main" onClick={toggle} aria-label={playing ? 'Pause' : 'Play this sentence'}>
          {playing
            ? <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" /></svg>
            : <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>}
        </button>
        <button className="round" onClick={() => go(at + 1)} disabled={at === cards.length - 1} aria-label="Next card">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      <div className="chips">
        <button className="chip" aria-pressed={spanish} onClick={() => setSpanish(!spanish)}>Español</button>
        <button className="chip" aria-pressed={slow} onClick={() => setSlow(!slow)}>Slow</button>
        <button className="chip" aria-pressed={auto} onClick={toggleAuto}>Auto play</button>
      </div>
      <p className="hint">Swipe or tap the sides to move · Tap the card to hear it again</p>
    </div>
  )
}
