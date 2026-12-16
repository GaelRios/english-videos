import { useEffect, useMemo, useState } from 'react'
import { speak } from '../speak'
import { student } from '../lib/db'
import { importantWords } from '../lib/transcript'
import Icon from './Icon'
import { Medal } from './Illustrations'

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

const PRAISE = ['¡Muy bien!', '¡Genial!', '¡Eres una estrella!', '¡Excelente!', '¡Súper!']
const PRAISE_EN = ['Great job!', 'Awesome!', 'Super!', 'Well done!', 'Fantastic!']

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

function Confetti() {
  const pieces = useMemo(() => Array.from({ length: 40 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.8, dur: 1.6 + Math.random() * 1.2,
    color: ['#e8222b', '#ffd23f', '#1546c2', '#2fbf71', '#ffffff'][i % 5], rot: Math.random() * 360,
  })), [])
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <i key={i} style={{ left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, rotate: `${p.rot}deg` }} />
      ))}
    </div>
  )
}

export default function Game({ video, onBack, active = true }) {
  const [round, setRound] = useState(0)
  const questions = useMemo(() => buildQuestions(video), [video, round])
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
    if (active && q?.type === 'listen') { const t = setTimeout(() => speak(q.item.word, 0.75), 300); return () => clearTimeout(t) }
  }, [q, active])

  useEffect(() => {
    if (done) {
      student.saveScore(video.id, hits, questions.length)
      if (hits / questions.length >= 0.5) speak(hits === questions.length ? 'Perfect! You are a star!' : 'Great job!', 0.9)
    }
  }, [done]) // eslint-disable-line react-hooks/exhaustive-deps

  function grade(ok) {
    setResults((r) => [...r, ok])
    setStreak((s) => (ok ? s + 1 : 0))
    if (ok) speak(PRAISE_EN[Math.floor(Math.random() * PRAISE_EN.length)], 0.95)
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
    return <div className="game"><p className="game-ask">Este video todavía no tiene juego.</p></div>
  }

  if (done) {
    const ratio = hits / questions.length
    const tier = ratio >= 0.75 ? 'gold' : ratio >= 0.5 ? 'silver' : 'bronze'
    return (
      <div className="game game-end" aria-live="polite">
        {ratio >= 0.5 && <Confetti />}
        <Medal tier={tier} perfect={ratio === 1} />
        <h2 className="game-big">{ratio === 1 ? '¡PERFECTO!' : ratio >= 0.5 ? '¡MUY BIEN!' : '¡BUEN INTENTO!'}</h2>
        <p className="game-ask">
          {student.name ? `${student.name}, a` : 'A'}certaste <b>{hits}</b> de <b>{questions.length}</b>
        </p>
        <div className="stars-row" aria-hidden="true">
          {questions.map((_, i) => <span key={i} className={results[i] ? 'on' : ''}><Icon name="star" size={30} /></span>)}
        </div>
        <div className="end-actions">
          <button type="button" className="btn btn-red big" onClick={restart}><Icon name="again" /> Jugar otra vez</button>
          <button type="button" className="btn btn-white big" onClick={onBack}><Icon name="chat" /> Ver subtítulos</button>
        </div>
      </div>
    )
  }

  const answered = picked !== null
  const ok = answered && (q.type === 'order' ? results[results.length - 1] : picked === q.answer)

  return (
    <div className="game">
      <div className="game-top">
        <div className="game-bar" aria-label={`Pregunta ${step + 1} de ${questions.length}`}>
          <span style={{ width: `${(step / questions.length) * 100}%` }} />
        </div>
        <span className={`streak ${streak >= 2 ? 'is-on' : ''}`} aria-label={`Racha de ${streak}`}><Icon name="flame" /> {streak}</span>
      </div>

      <div key={step} className="game-card">
        {q.type === 'meaning' && (
          <>
            <p className="game-ask">¿Qué significa?</p>
            <div className="game-emoji" aria-hidden="true">{q.item.emoji}</div>
            <p className="game-word"><span lang="en">{q.item.word}</span>
              <button type="button" className="icon-btn" aria-label="Escuchar" onClick={() => speak(q.item.word, 0.75)}><Icon name="speaker" /></button></p>
          </>
        )}
        {q.type === 'word' && (
          <>
            <p className="game-ask">¿Cómo se dice en inglés?</p>
            <div className="game-emoji" aria-hidden="true">{q.item.emoji}</div>
            <p className="game-word">{q.item.meaning}</p>
          </>
        )}
        {q.type === 'listen' && (
          <>
            <p className="game-ask">Escucha y elige</p>
            <button type="button" className="listen-btn" aria-label="Escuchar otra vez" onClick={() => speak(q.item.word, 0.75)}><Icon name="speaker" size={56} /></button>
            <div className="game-emoji small" aria-hidden="true">{answered ? (q.item.emoji || <span lang="en" className="reveal-word">{q.item.word}</span>) : <span className="mystery">?</span>}</div>
          </>
        )}
        {q.type === 'phrase' && (
          <>
            <p className="game-ask">¿Qué significa esta frase?</p>
            <p className="game-word phrase"><span lang="en">{q.line.en}</span>
              <button type="button" className="icon-btn" aria-label="Escuchar" onClick={() => speak(q.line.en, 0.8)}><Icon name="speaker" /></button></p>
          </>
        )}
        {q.type === 'blank' && (
          <>
            <p className="game-ask">Completa la frase</p>
            <p className="blank-line" lang="en">
              {q.before} <span className={`blank ${answered ? (ok ? 'good' : 'bad') : ''}`}>{answered ? q.raw : '____'}</span> {q.after}
            </p>
            <p className="hint-es">{q.line.es}</p>
          </>
        )}
        {q.type === 'order' && (
          <>
            <p className="game-ask">Ordena la frase</p>
            <p className="hint-es">{q.line.es}</p>
            <div className={`order-slot ${answered ? (ok ? 'good' : 'bad') : ''}`} lang="en">
              {built.length === 0 && <span className="slot-hint">Toca las palabras en orden</span>}
              {built.map((k, i) => (
                <button key={i} type="button" className="token placed" disabled={answered} onClick={() => setBuilt((b) => b.filter((_, j) => j !== i))}>{q.tokens[k]}</button>
              ))}
            </div>
            <div className="order-pool" lang="en">
              {q.mixed.map(({ t, k }) => (
                <button key={k} type="button" className="token" disabled={answered || built.includes(k)} onClick={() => setBuilt((b) => [...b, k])}>{t}</button>
              ))}
            </div>
            {answered && !ok && <p className="correct-was"><Icon name="check" size={20} /> {q.line.en}</p>}
          </>
        )}

        {q.options && (
          <div className="game-options">
            {q.options.map((opt) => {
              let cls = 'option'
              if (answered && opt === q.answer) cls += ' correct'
              else if (picked === opt) cls += ' wrong'
              return (
                <button key={opt} type="button" className={cls} onClick={() => choose(opt)} disabled={answered && opt !== picked && opt !== q.answer}
                  lang={q.type === 'meaning' || q.type === 'phrase' ? 'es' : 'en'}>
                  {opt}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <p className={`feedback ${answered ? (ok ? 'good' : 'bad') : ''}`} aria-live="polite">
        {answered && (ok ? PRAISE[step % PRAISE.length] : '¡Casi! Mira la respuesta')}
      </p>

      {q.type === 'order' && !answered && (
        <button type="button" className="btn btn-yellow big" onClick={checkOrder} disabled={built.length !== q.tokens.length}><Icon name="check" /> Comprobar</button>
      )}
      {answered && <button type="button" className="btn btn-red big" onClick={next}>{step + 1 < questions.length ? 'Siguiente' : 'Ver resultado'} <Icon name="next" /></button>}
    </div>
  )
}
