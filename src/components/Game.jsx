import { useEffect, useMemo, useState } from 'react'
import { speak } from '../speak'
import { student } from '../lib/db'
import { importantWords } from '../lib/transcript'
import Icon from './Icon'
import { Medal } from './Illustrations'
import { LogoMark } from './Logo'

const shuffle = (arr) => {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
const norm = (s) => String(s).trim().toLowerCase()

// Opciones incorrectas sin repetidos ni sinónimos (si dos palabras significan lo mismo, no compiten)
function vocabDistractors(vocab, item, key, n) {
  const seen = new Set([norm(item[key])])
  const out = []
  for (const x of shuffle(vocab)) {
    if (norm(x.meaning) === norm(item.meaning) || norm(x.word) === norm(item.word)) continue
    if (seen.has(norm(x[key]))) continue
    seen.add(norm(x[key]))
    out.push(x[key])
    if (out.length === n) break
  }
  return out
}

// Solo palabras "normales" (letras y apóstrofo, con puntuación al final): evita opciones raras
const WORD_TOKEN = /^([A-Za-z][A-Za-z']*)[.,!?;:]*$/
const cleanWord = (token) => token.match(WORD_TOKEN)?.[1] ?? ''

const PRAISE = ['Great job!', 'Awesome!', 'You are a star!', 'Excellent!', 'Super!']

// Instrucciones de cada tipo de pregunta: título, pasos cortos y un emoji que lo representa
const HOW = {
  meaning: { emoji: '🤔', title: 'What does it mean?', steps: ['Read the English word.', 'Tap the right meaning.'] },
  word: { emoji: '💬', title: 'Say it in English!', steps: ['Read the word.', 'Tap the same word in English.'] },
  listen: { emoji: '👂', title: 'Listen and choose', steps: ['Tap the big speaker to listen.', 'Tap the word you hear.'] },
  phrase: { emoji: '📖', title: 'What does it mean?', steps: ['Read the sentence from the video.', 'Tap the right translation.'] },
  blank: { emoji: '✏️', title: 'Fill in the blank', steps: ['Read the sentence.', 'Tap the missing word.'] },
  order: { emoji: '🧩', title: 'Put the words in order', steps: ['Tap the words in the right order.', 'Tap a word again to take it out.', 'Tap “Check”.'] },
}
const howText = (type) => `${HOW[type].title}. ${HOW[type].steps.join(' ')}`

/**
 * Crea las preguntas solo con lo que dice el video:
 *  - palabras importantes de sus subtítulos: "escucha y elige", "completa la frase"
 *  - sus frases reales: "¿qué significa esta frase?" (con el español del video) y "ordena la frase"
 *  - si el profe escribió el significado de alguna palabra: "¿qué significa?" y "¿cómo se dice?"
 */
const MAX_QUESTIONS = 8

function buildQuestions(video) {
  const lines = (video.lines ?? []).filter((l) => l.en?.trim())
  // Vocabulario del profe, sin repetidos
  const vocab = []
  for (const v of video.vocab ?? []) {
    if (v.word?.trim() && v.meaning?.trim() && !vocab.some((x) => norm(x.word) === norm(v.word))) vocab.push(v)
  }
  const wordMap = new Map() // todas las palabras del video: minúsculas → forma original
  for (const l of lines) for (const t of l.en.split(/\s+/)) {
    const w = cleanWord(t)
    if (w.length > 2 && !wordMap.has(norm(w))) wordMap.set(norm(w), w)
  }
  const allWords = [...wordMap.values()]
  // Palabras clave: las del profe (si salen en el video o no) y las importantes del video
  const keyWords = [...new Set([...vocab.map((v) => norm(v.word)), ...importantWords(lines, 12)])]
  const contentWords = new Set(importantWords(lines, 200))
  const emojiOf = (w) => vocab.find((v) => norm(v.word) === norm(w))?.emoji

  const groups = []

  // 1. Significados escritos por el profe
  const vocabQs = []
  const vTypes = ['meaning', 'word']
  for (const v of shuffle(vocab)) {
    if (vocabQs.length >= 3) break
    const type = vTypes[vocabQs.length % 2]
    const key = type === 'meaning' ? 'meaning' : 'word'
    const others = vocabDistractors(vocab, v, key, 2)
    if (others.length < 1) continue // sin opciones reales no hay pregunta
    vocabQs.push({ type, item: v, answer: v[key], options: shuffle([v[key], ...others]) })
  }
  groups.push(vocabQs)

  // 2. Escucha y elige: palabras importantes del video
  const listenQs = []
  for (const w of shuffle(keyWords)) {
    if (listenQs.length >= 2) break
    const others = shuffle(keyWords.filter((x) => x !== w)).slice(0, 2)
    if (others.length < 2) break
    listenQs.push({ type: 'listen', item: { word: w, emoji: emojiOf(w) }, answer: w, options: shuffle([w, ...others]) })
  }
  groups.push(listenQs)

  // 3. ¿Qué significa esta frase? Con la traducción real del video
  const withEs = lines.filter((l) => l.es?.trim())
  const phraseQs = []
  for (const l of shuffle(withEs)) {
    if (phraseQs.length >= 2) break
    const others = [...new Set(shuffle(withEs.filter((x) => norm(x.es) !== norm(l.es))).map((x) => x.es))].slice(0, 2)
    if (others.length < 2) break
    phraseQs.push({ type: 'phrase', line: l, answer: l.es, options: shuffle([l.es, ...others]) })
  }
  groups.push(phraseQs)

  // 4. Ordena la frase
  const orderQs = shuffle(lines.filter((l) => { const n = l.en.split(/\s+/).length; return n >= 3 && n <= 7 }))
    .slice(0, 2)
    .map((l) => {
      const tokens = l.en.split(/\s+/)
      let mixed = shuffle(tokens.map((t, k) => ({ t, k })))
      if (mixed.every((m, k) => m.k === k)) mixed = mixed.reverse()
      return { type: 'order', line: l, tokens, mixed }
    })
  groups.push(orderQs)

  // 5. Completa la frase: se esconde de preferencia una palabra importante
  const blankQs = []
  for (const l of shuffle(lines)) {
    if (blankQs.length >= 3) break
    const words = l.en.split(/\s+/)
    const candidates = words.map((t, k) => ({ w: cleanWord(t), k })).filter((x) => x.w.length > 2)
    if (!candidates.length) continue
    const key = candidates.filter((x) => keyWords.includes(norm(x.w)))
    const pool = key.length ? key : candidates
    const { w, k } = pool[Math.floor(Math.random() * pool.length)]
    // Opciones: otras palabras con contenido del video (no "the", "and"…)
    const content = allWords.filter((x) => norm(x) !== norm(w) && contentWords.has(norm(x)))
    const rest = allWords.filter((x) => norm(x) !== norm(w) && !contentWords.has(norm(x)))
    const others = [...shuffle(content), ...shuffle(rest)].slice(0, 2)
    if (others.length < 2) continue
    blankQs.push({ type: 'blank', line: l, before: words.slice(0, k).join(' '), after: words.slice(k + 1).join(' '), raw: words[k], answer: w, options: shuffle([w, ...others]) })
  }
  groups.push(blankQs)

  // Reparte: una de cada tipo por turnos hasta llenar el juego
  const qs = []
  while (qs.length < MAX_QUESTIONS && groups.some((g) => g.length)) {
    for (const g of groups) if (g.length && qs.length < MAX_QUESTIONS) qs.push(g.shift())
  }
  return qs
}

const CONFETTI_COLORS = ['#e63e62', '#ffd84d', '#3b8beb', '#1fa463', '#8b6cf0', '#ff9f43']

function Confetti({ count = 40 }) {
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.8, dur: 1.6 + Math.random() * 1.2,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length], rot: Math.random() * 360,
  })), [count])
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <i key={i} style={{ left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, rotate: `${p.rot}deg` }} />
      ))}
    </div>
  )
}

// Estrellitas que saltan al acertar
function StarBurst() {
  return (
    <div className="star-burst" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => <i key={i} style={{ '--a': `${i * 45}deg` }}><Icon name="star" size={22} /></i>)}
    </div>
  )
}

// Mascota (la tele del logo) que reacciona: 'idle', 'happy' o 'sad'
function Buddy({ mood }) {
  return <div className={`buddy buddy-${mood}`} aria-hidden="true"><LogoMark size={64} /></div>
}

// Explicación de la pregunta: emoji, título, pasos numerados y botón para escucharla
function HowTo({ type }) {
  const how = HOW[type]
  return (
    <div className="howto-box">
      <span className="howto-emoji" aria-hidden="true">{how.emoji}</span>
      <div className="howto-text">
        <h3>{how.title}</h3>
        <ol>{how.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      </div>
      <button type="button" className="icon-btn" aria-label="Listen to the instructions" title="Listen" onClick={() => speak(howText(type), 0.9)}><Icon name="speaker" /></button>
    </div>
  )
}

// Pantalla de inicio del juego: qué se va a hacer
function Intro({ questions, onStart }) {
  const types = [...new Set(questions.map((q) => q.type))]
  return (
    <div className="game game-intro">
      <Buddy mood="idle" />
      <h2 className="game-big">Let’s play!</h2>
      <p className="game-ask">{questions.length} questions about this video. Get a star for each right answer!</p>
      <ul className="intro-list">
        {types.map((t, i) => (
          <li key={t} style={{ '--i': i }}><span aria-hidden="true">{HOW[t].emoji}</span> {HOW[t].title}</li>
        ))}
      </ul>
      <p className="meta">Tip: tap <Icon name="speaker" size={16} /> to hear the instructions.</p>
      <button type="button" className="btn btn-yellow big start-btn" onClick={onStart}><Icon name="play" /> Start!</button>
    </div>
  )
}

export default function Game({ video, onBack, active = true }) {
  const [round, setRound] = useState(0)
  const questions = useMemo(() => buildQuestions(video), [video, round])
  const [started, setStarted] = useState(false)
  const [step, setStep] = useState(0)
  const [picked, setPicked] = useState(null) // respuesta elegida (o 'checked' para ordenar)
  const [built, setBuilt] = useState([]) // índices elegidos en "ordenar"
  const [results, setResults] = useState([])
  const [streak, setStreak] = useState(0)

  const q = questions[step]
  const done = step >= questions.length && questions.length > 0
  const hits = results.filter(Boolean).length

  // "Escucha y elige": dice la palabra al aparecer
  useEffect(() => {
    if (started && active && q?.type === 'listen') { const t = setTimeout(() => speak(q.item.word, 0.75), 400); return () => clearTimeout(t) }
  }, [q, active, started])

  useEffect(() => {
    if (done) {
      student.saveScore(video.id, hits, questions.length)
      if (hits / questions.length >= 0.5) speak(hits === questions.length ? 'Perfect! You are a star!' : 'Great job!', 0.9)
    }
  }, [done]) // eslint-disable-line react-hooks/exhaustive-deps

  function grade(ok) {
    setResults((r) => [...r, ok])
    setStreak((s) => (ok ? s + 1 : 0))
    if (ok) speak(PRAISE[Math.floor(Math.random() * PRAISE.length)], 0.95)
  }

  function choose(opt) {
    if (picked) return
    setPicked(opt)
    const ok = opt === q.answer
    grade(ok)
    if (!ok && q.item) setTimeout(() => speak(q.item.word, 0.75), 700)
  }

  function checkOrder() {
    setPicked('checked')
    const ok = built.map((k) => q.tokens[k]).join(' ') === q.tokens.join(' ')
    grade(ok)
    if (!ok) setTimeout(() => speak(q.line.en, 0.8), 700)
  }

  function next() {
    setPicked(null)
    setBuilt([])
    setStep((s) => s + 1)
  }

  function restart() {
    setRound((r) => r + 1)
    setStep(0); setPicked(null); setBuilt([]); setResults([]); setStreak(0)
  }

  if (!questions.length) {
    return <div className="game"><p className="game-ask">This video has no game yet.</p></div>
  }

  if (!started) return <Intro questions={questions} onStart={() => setStarted(true)} />

  if (done) {
    const ratio = hits / questions.length
    const tier = ratio >= 0.75 ? 'gold' : ratio >= 0.5 ? 'silver' : 'bronze'
    return (
      <div className="game game-end" aria-live="polite">
        {ratio >= 0.5 && <Confetti />}
        <Medal tier={tier} perfect={ratio === 1} />
        <h2 className="game-big">{ratio === 1 ? 'PERFECT!' : ratio >= 0.5 ? 'WELL DONE!' : 'GOOD TRY!'}</h2>
        <p className="game-ask">
          {student.name ? `${student.name}, you` : 'You'} got <b>{hits}</b> out of <b>{questions.length}</b> right
        </p>
        <div className="stars-row" aria-hidden="true">
          {questions.map((_, i) => <span key={i} className={results[i] ? 'on' : ''} style={{ '--i': i }}><Icon name="star" size={30} /></span>)}
        </div>
        {ratio < 1 && <p className="meta">Play again to get all the stars!</p>}
        <div className="end-actions">
          <button type="button" className="btn btn-red big" onClick={restart}><Icon name="again" /> Play again</button>
          <button type="button" className="btn btn-white big" onClick={onBack}><Icon name="chat" /> Subtitles</button>
        </div>
      </div>
    )
  }

  const answered = picked !== null
  const ok = answered && (q.type === 'order' ? results[results.length - 1] : picked === q.answer)
  const mood = !answered ? 'idle' : ok ? 'happy' : 'sad'

  return (
    <div className="game">
      <div className="game-top">
        <span className="q-count">Question {step + 1} / {questions.length}</span>
        <div className="game-bar" aria-hidden="true">
          <span style={{ width: `${((step + (answered ? 1 : 0)) / questions.length) * 100}%` }} />
        </div>
        <span className={`streak ${streak >= 2 ? 'is-on' : ''}`} aria-label={`Streak: ${streak}`} title="Right answers in a row"><Icon name="flame" /> {streak}</span>
      </div>

      <div key={step} className="game-card">
        <HowTo type={q.type} />

        {q.type === 'meaning' && (
          <>
            <div className="game-emoji" aria-hidden="true">{q.item.emoji}</div>
            <p className="game-word"><span lang="en">{q.item.word}</span>
              <button type="button" className="icon-btn" aria-label="Listen" onClick={() => speak(q.item.word, 0.75)}><Icon name="speaker" /></button></p>
          </>
        )}
        {q.type === 'word' && (
          <>
            <div className="game-emoji" aria-hidden="true">{q.item.emoji}</div>
            <p className="game-word" lang="es">{q.item.meaning}</p>
          </>
        )}
        {q.type === 'listen' && (
          <>
            <button type="button" className="listen-btn" aria-label="Listen again" onClick={() => speak(q.item.word, 0.75)}><Icon name="speaker" size={56} /></button>
            <div className="game-emoji small" aria-hidden="true">{answered ? (q.item.emoji || <span lang="en" className="reveal-word">{q.item.word}</span>) : <span className="mystery">?</span>}</div>
          </>
        )}
        {q.type === 'phrase' && (
          <p className="game-word phrase"><span lang="en">{q.line.en}</span>
            <button type="button" className="icon-btn" aria-label="Listen" onClick={() => speak(q.line.en, 0.8)}><Icon name="speaker" /></button></p>
        )}
        {q.type === 'blank' && (
          <>
            <p className="blank-line" lang="en">
              {q.before} <span className={`blank ${answered ? (ok ? 'good' : 'bad') : ''}`}>{answered ? q.raw : '____'}</span> {q.after}
            </p>
            {q.line.es && <p className="hint-es" lang="es">{q.line.es}</p>}
          </>
        )}
        {q.type === 'order' && (
          <>
            {q.line.es && <p className="hint-es" lang="es">{q.line.es}</p>}
            <div className={`order-slot ${answered ? (ok ? 'good' : 'bad') : ''}`} lang="en">
              {built.length === 0 && <span className="slot-hint">Your sentence goes here</span>}
              {built.map((k, i) => (
                <button key={i} type="button" className="token placed" disabled={answered} onClick={() => setBuilt((b) => b.filter((_, j) => j !== i))}>{q.tokens[k]}</button>
              ))}
            </div>
            <div className="order-pool" lang="en">
              {q.mixed.map(({ t, k }, i) => (
                <button key={k} type="button" className="token" style={{ '--i': i }} disabled={answered || built.includes(k)} onClick={() => setBuilt((b) => [...b, k])}>{t}</button>
              ))}
            </div>
            {answered && !ok && <p className="correct-was"><Icon name="check" size={20} /> {q.line.en}</p>}
          </>
        )}

        {q.options && (
          <div className="game-options">
            {q.options.map((opt, i) => {
              let cls = 'option'
              if (answered && opt === q.answer) cls += ' correct'
              else if (picked === opt) cls += ' wrong'
              return (
                <button key={opt} type="button" className={cls} style={{ '--i': i }} onClick={() => choose(opt)} disabled={answered && opt !== picked && opt !== q.answer}
                  lang={q.type === 'meaning' || q.type === 'phrase' ? 'es' : 'en'}>
                  <span className="opt-letter" aria-hidden="true">{'ABC'[i]}</span> {opt}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="feedback-row">
        <Buddy mood={mood} />
        <p className={`feedback ${answered ? (ok ? 'good' : 'bad') : ''}`} aria-live="polite">
          {!answered && (q.type === 'order' ? 'Build the sentence!' : 'Choose an answer!')}
          {answered && (ok ? PRAISE[step % PRAISE.length] : 'Almost! Look at the right answer.')}
        </p>
        {answered && ok && <StarBurst />}
      </div>

      {q.type === 'order' && !answered && (
        <button type="button" className="btn btn-yellow big" onClick={checkOrder} disabled={built.length !== q.tokens.length}><Icon name="check" /> Check</button>
      )}
      {answered && <button type="button" className="btn btn-red big next-btn" onClick={next}>{step + 1 < questions.length ? 'Next' : 'See my stars'} <Icon name="next" /></button>}
    </div>
  )
}
