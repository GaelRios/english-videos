import { collection, query, where } from 'firebase/firestore'
import { useEffect, useRef, useState } from 'react'
import { call, db } from '../lib/firebase.js'
import { useLive } from '../lib/live.js'

// ---------- Ayudas ----------
const shuffle = (list) => {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
const pick = (list, n) => shuffle(list).slice(0, n)

// Voz en inglés del dispositivo (la mejor que tenga)
export function speak(text, rate = 0.95) {
  if (!('speechSynthesis' in window)) return false
  speechSynthesis.cancel()
  const say = new SpeechSynthesisUtterance(text)
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))
  say.voice = voices.find((v) => /natural|neural|online|google|samantha|aria|jenny/i.test(v.name)) ?? voices[0] ?? null
  say.lang = 'en-US'
  say.rate = rate
  speechSynthesis.speak(say)
  return true
}

// Sonidos cortos hechos aquí mismo (sin archivos)
let sound
function beep(kind) {
  try {
    sound ??= new AudioContext()
    const notes = { good: [660, 880], bad: [220, 160], win: [523, 659, 784, 1047] }[kind]
    notes.forEach((f, i) => {
      const o = sound.createOscillator()
      const g = sound.createGain()
      o.type = kind === 'bad' ? 'square' : 'triangle'
      o.frequency.value = f
      const t = sound.currentTime + i * 0.09
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
      o.connect(g).connect(sound.destination)
      o.start(t)
      o.stop(t + 0.2)
    })
  } catch { /* sin sonido no pasa nada */ }
}

const GAMES = [
  { id: 'match', name: 'Match Up', how: 'Flip two cards. Find each English word and its Spanish meaning.', needs: 'words' },
  { id: 'rain', name: 'Word Rain', how: 'Words fall from the sky. Tap the English word that matches the Spanish word before it lands.', needs: 'words' },
  { id: 'builder', name: 'Sentence Builder', how: 'Read the Spanish sentence. Tap the English words in the right order.', needs: 'sentences' },
  { id: 'listen', name: 'Listen Up', how: 'Listen to the English word and choose what it means. Be fast for extra points!', needs: 'words' },
]

// ---------- Área de juegos ----------
export default function Games({ me }) {
  const decks = useLive(() => query(collection(db, 'decks'), where('published', '==', true), where('level', '==', me.level)), `decks-${me.level}`)
  const scores = useLive(() => query(collection(db, 'scores'), where('studentId', '==', me.id)), `scores-${me.id}`)
  const [deckId, setDeckId] = useState(null)
  const [playing, setPlaying] = useState(null)
  const [result, setResult] = useState(null)

  if (decks.error) return <p className="error" role="alert">We couldn’t load the games. Reload the page.</p>
  if (!decks.data) return <p className="loading" role="status">Loading…</p>
  if (decks.data.length === 0) return <p className="note">Your teacher hasn’t added word lists for {me.level} yet.</p>
  const list = [...decks.data].sort((a, b) => a.title.localeCompare(b.title))
  const deck = list.find((d) => d.id === deckId) ?? list[0]
  const best = (game) => scores.data?.find((s) => s.deckId === deck.id && s.game === game)?.best

  async function finish(score) {
    const game = playing
    setPlaying(null)
    setResult({ game, score, saving: true })
    beep('win')
    try {
      const r = await call('saveScore', { deckId: deck.id, game, score: Math.min(5000, Math.round(score)) })
      setResult({ game, score, record: r.record, best: r.best })
    } catch {
      setResult({ game, score, failed: true })
    }
  }

  if (playing) {
    const Game = { match: MatchUp, rain: WordRain, builder: Builder, listen: ListenUp }[playing]
    return (
      <section className="game-wrap">
        <div className="head"><h2>{GAMES.find((g) => g.id === playing).name}</h2><button className="link" onClick={() => setPlaying(null)}>Quit</button></div>
        <Game deck={deck} onDone={finish} />
      </section>
    )
  }
  return (
    <section className="games">
      {result && (
        <div className="result-pop" role="status">
          <p className="big-score">{result.score}</p>
          <p>{result.record ? 'New record!' : result.failed ? 'We couldn’t save this score.' : result.saving ? 'Saving…' : `Your best: ${result.best}`}</p>
          <div className="row center-row">
            <button className="btn" onClick={() => { setResult(null); setPlaying(result.game) }}>Play again</button>
            <button className="btn second" onClick={() => setResult(null)}>Close</button>
          </div>
        </div>
      )}
      <div className="deck-picker" role="radiogroup" aria-label="Word list">
        {list.map((d) => (
          <button key={d.id} role="radio" aria-checked={d.id === deck.id} className="chip" onClick={() => setDeckId(d.id)}>{d.title}</button>
        ))}
      </div>
      <div className="game-grid">
        {GAMES.map((g) => {
          const ready = g.needs === 'words' ? deck.words.length >= 6 : deck.sentences.length >= 3
          return (
            <button key={g.id} className={`game-tile g-${g.id}`} disabled={!ready} onClick={() => { setResult(null); setPlaying(g.id) }}>
              <span className="game-name">{g.name}</span>
              <span className="game-how">{ready ? g.how : 'This list has no sentences yet.'}</span>
              <span className="game-best">{best(g.id) !== undefined ? `Best: ${best(g.id)}` : 'Not played yet'}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

// ---------- Match Up: memoria de parejas ----------
function MatchUp({ deck, onDone }) {
  const [tiles] = useState(() => shuffle(pick(deck.words, 6).flatMap((w, i) => [
    { key: `${i}en`, pair: i, text: w.en, lang: 'en' }, { key: `${i}es`, pair: i, text: w.es, lang: 'es' },
  ])))
  const [open, setOpen] = useState([])
  const [found, setFound] = useState([])
  const [moves, setMoves] = useState(0)
  const [start] = useState(() => Date.now())
  const [seconds, setSeconds] = useState(0)
  useEffect(() => { const t = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 500); return () => clearInterval(t) }, [start])

  function flip(i) {
    if (open.length === 2 || open.includes(i) || found.includes(tiles[i].pair)) return
    const next = [...open, i]
    setOpen(next)
    if (tiles[i].lang === 'en') speak(tiles[i].text)
    if (next.length < 2) return
    setMoves((m) => m + 1)
    const [a, b] = next.map((k) => tiles[k])
    if (a.pair === b.pair) {
      beep('good')
      const all = [...found, a.pair]
      setFound(all)
      setOpen([])
      if (all.length === 6) setTimeout(() => onDone(Math.max(100, 1200 - (Math.floor((Date.now() - start) / 1000)) * 8 - Math.max(0, moves + 1 - 6) * 25)), 600)
    } else {
      beep('bad')
      setTimeout(() => setOpen([]), 800)
    }
  }
  return (
    <>
      <div className="game-bar"><span>Time: {seconds}s</span><span>Moves: {moves}</span><span>Pairs: {found.length}/6</span></div>
      <div className="memory">
        {tiles.map((t, i) => {
          const up = open.includes(i) || found.includes(t.pair)
          return (
            <button key={t.key} className={`flip ${up ? 'up' : ''} ${found.includes(t.pair) ? 'done' : ''}`} onClick={() => flip(i)} aria-label={up ? t.text : 'Hidden card'}>
              <span className="face back" aria-hidden="true">?</span>
              <span className={`face front ${t.lang}`} lang={t.lang}>{t.text}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}

// ---------- Word Rain: palabras que caen ----------
function WordRain({ deck, onDone }) {
  const field = useRef(null)
  const fall = useRef({ y: 0, last: 0 })
  const [round, setRound] = useState(() => makeRound(deck, null))
  const [lives, setLives] = useState(3)
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(1)
  const [hit, setHit] = useState(null) // { lane, ok }
  const [count, setCount] = useState(0)
  const totals = useRef({ score: 0, lives: 3 }) // al día aunque React no haya pintado
  const speed = Math.max(2.6, 6 - count * 0.25) // segundos para caer

  useEffect(() => {
    if (hit) return
    fall.current = { y: 0, last: performance.now() }
    let frame
    const tick = (now) => {
      const f = fall.current
      f.y += (now - f.last) / 1000 / speed
      f.last = now
      field.current?.style.setProperty('--y', Math.min(f.y, 1))
      if (f.y >= 1) return miss(-1)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [round, hit])

  function next() {
    const { score: total, lives: left } = totals.current
    if (left <= 0 || count + 1 >= 20) return setTimeout(() => onDone(total + left * 50), 650)
    setTimeout(() => { setHit(null); setRound(makeRound(deck, round.word)); setCount((c) => c + 1) }, 650)
  }
  function miss(lane) {
    beep('bad')
    totals.current.lives -= 1
    setLives(totals.current.lives)
    setCombo(1)
    setHit({ lane, ok: false })
    next()
  }
  function tap(lane) {
    if (hit) return
    if (lane !== round.answer) return miss(lane)
    beep('good')
    speak(round.word.en)
    const points = Math.round(100 * combo * (1.2 - fall.current.y * 0.5))
    totals.current.score += points
    setScore(totals.current.score)
    setCombo((c) => Math.min(5, c + 1))
    setHit({ lane, ok: true, points })
    next()
  }
  return (
    <>
      <div className="game-bar"><span>Lives: {lives}/3</span><span>Score: {score}</span><span>Combo ×{combo}</span></div>
      <div className="rain-field" ref={field}>
        {round.options.map((w, lane) => (
          <button key={`${count}-${lane}`} className={`drop lane${lane} ${hit?.lane === lane ? (hit.ok ? 'pop' : 'boom') : ''} ${hit && !hit.ok && lane === round.answer ? 'show' : ''}`} onClick={() => tap(lane)}>
            {w.en}{hit?.lane === lane && hit.ok && <small>+{hit.points}</small>}
          </button>
        ))}
        <div className="ground" lang="es">{round.word.es}</div>
      </div>
    </>
  )
}
function makeRound(deck, last) {
  const word = pick(deck.words.filter((w) => w !== last), 1)[0]
  const options = shuffle([word, ...pick(deck.words.filter((w) => w !== word), 2)])
  return { word, options, answer: options.indexOf(word) }
}

// ---------- Sentence Builder: ordenar palabras ----------
function Builder({ deck, onDone }) {
  const [rounds] = useState(() => pick(deck.sentences, Math.min(6, deck.sentences.length)))
  const [at, setAt] = useState(0)
  const [placed, setPlaced] = useState([])
  const [state, setState] = useState(null) // null, 'right', 'wrong', 'shown'
  const [score, setScore] = useState(0)
  const [tries, setTries] = useState(0)
  const sentence = rounds[at]
  const target = sentence.en.split(' ')
  const [chips, setChips] = useState(() => scramble(rounds[0].en))
  const left = chips.filter((c) => !placed.includes(c.id))

  function place(chip) {
    if (state === 'right' || state === 'shown') return
    const next = [...placed, chip.id]
    setPlaced(next)
    setState(null)
    if (next.length === target.length) {
      const said = next.map((id) => chips.find((c) => c.id === id).text)
      if (said.join(' ') === target.join(' ')) {
        beep('good')
        speak(sentence.en)
        setState('right')
        setScore((s) => s + Math.max(50, 200 - tries * 50))
      } else {
        beep('bad')
        setState('wrong')
        setTries((t) => t + 1)
      }
    }
  }
  function nextRound() {
    if (at + 1 >= rounds.length) return onDone(score)
    setAt(at + 1)
    setChips(scramble(rounds[at + 1].en))
    setPlaced([])
    setState(null)
    setTries(0)
  }
  return (
    <>
      <div className="game-bar"><span>Sentence {at + 1}/{rounds.length}</span><span>Score: {score}</span></div>
      <p className="prompt-es" lang="es">{sentence.es}</p>
      <div className={`answer-line ${state ?? ''}`} aria-live="polite">
        {state === 'shown'
          ? target.map((t, i) => <span key={i} className="word-chip placed">{t}</span>)
          : placed.map((id) => { const c = chips.find((x) => x.id === id); return <button key={id} className="word-chip placed" onClick={() => { setPlaced(placed.filter((p) => p !== id)); setState(null) }}>{c.text}</button> })}
        {placed.length === 0 && state !== 'shown' && <span className="note">Tap the words below</span>}
      </div>
      {state !== 'shown' && state !== 'right' && <div className="chip-pool">{left.map((c) => <button key={c.id} className="word-chip" onClick={() => place(c)}>{c.text}</button>)}</div>}
      {state === 'wrong' && <p className="feedback bad">Almost! Tap a word to take it back and try again.</p>}
      {state === 'right' && <p className="feedback good">Perfect!</p>}
      <div className="row center-row">
        {(state === 'right' || state === 'shown') && <button className="btn" onClick={nextRound}>{at + 1 >= rounds.length ? 'Finish' : 'Next sentence'}</button>}
        {state !== 'right' && state !== 'shown' && <button className="link" onClick={() => { setState('shown'); speak(sentence.en) }}>Show me</button>}
      </div>
    </>
  )
}
const scramble = (en) => {
  const chips = en.split(' ').map((text, id) => ({ id, text }))
  let mixed = shuffle(chips)
  for (let i = 0; i < 5 && mixed.every((c, k) => c.id === k); i++) mixed = shuffle(chips)
  return mixed
}

// ---------- Listen Up: escuchar y elegir ----------
function ListenUp({ deck, onDone }) {
  const [rounds] = useState(() => pick(deck.words, Math.min(10, deck.words.length)).map((word) => ({ word, options: shuffle([word, ...pick(deck.words.filter((w) => w !== word), 3)]) })))
  const [at, setAt] = useState(0)
  const [chosen, setChosen] = useState(null)
  const [score, setScore] = useState(0)
  const [started, setStarted] = useState(() => Date.now())
  const [canSpeak] = useState(() => 'speechSynthesis' in window)
  const round = rounds[at]
  useEffect(() => { if (canSpeak) speak(round.word.en, 0.9); setStarted(Date.now()) }, [at])

  function choose(w) {
    if (chosen) return
    setChosen(w)
    let total = score
    if (w === round.word) {
      beep('good')
      total += 100 + Math.max(0, Math.round(100 - (Date.now() - started) / 60))
      setScore(total)
    } else beep('bad')
    setTimeout(() => {
      if (at + 1 >= rounds.length) return onDone(total)
      setChosen(null)
      setAt(at + 1)
    }, 900)
  }
  return (
    <>
      <div className="game-bar"><span>Word {at + 1}/{rounds.length}</span><span>Score: {score}</span></div>
      <div className="listen-stage">
        <button className="round main big" onClick={() => speak(round.word.en, 0.8)} aria-label="Hear the word again"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" /></svg></button>
        {!canSpeak && <p className="prompt-en">{round.word.en}</p>}
        {chosen && <p className="prompt-en">{round.word.en}</p>}
      </div>
      <div className="choice-grid">
        {round.options.map((w) => (
          <button key={w.en} lang="es" className={`choice ${chosen ? (w === round.word ? 'right' : w === chosen ? 'wrong' : '') : ''}`} onClick={() => choose(w)}>{w.es}</button>
        ))}
      </div>
    </>
  )
}
