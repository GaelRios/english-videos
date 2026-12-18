// Lógica pura del examen inicial (sin Firebase): armar, mostrar y calificar.
import { randomInt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { BANK, byId } from './bank.js'

const AUDIO = JSON.parse(readFileSync(new URL('./audio.json', import.meta.url), 'utf8'))

export const LEVELS = ['A1', 'A2', 'B1']
export const DURATION_MS = 25 * 60_000
export const GRACE_MS = 10_000
// Cuántas preguntas de cada nivel: escritas y de escuchar
export const PLAN = { A1: { text: 4, listening: 2 }, A2: { text: 6, listening: 3 }, B1: { text: 6, listening: 3 } }
// Para tener un nivel hay que acertar al menos 2 de cada 3 (adivinando todo, la probabilidad es ~1%)
export const PASS = 2 / 3

export function shuffle(list) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

// De lo fácil a lo difícil; preguntas y opciones al azar para cada alumno
export function buildExam() {
  return LEVELS.flatMap((level) => {
    const pool = BANK.filter((x) => x.level === level)
    const pick = (listening, n) => shuffle(pool.filter((x) => (x.skill === 'listening') === listening)).slice(0, n)
    return shuffle([...pick(false, PLAN[level].text), ...pick(true, PLAN[level].listening)])
      .map((x) => ({ id: x.id, order: shuffle(x.options.map((_, i) => i)) }))
  })
}

// Lo ÚNICO que viaja al navegador: ni la respuesta, ni el nivel, ni el texto del audio, ni el id del banco
export function publicQuestion(item) {
  const x = byId.get(item.id)
  return {
    skill: x.skill,
    prompt: x.prompt,
    passage: x.passage ?? null,
    audio: x.script ? `/audio/${AUDIO[x.id]}.mp3` : null,
    options: item.order.map((i) => x.options[i]),
  }
}

// answers[i] = posición elegida en pantalla, o null si no contestó
export function grade(items, answers) {
  const scores = Object.fromEntries(LEVELS.map((l) => [l, { hits: 0, total: 0 }]))
  items.forEach((item, i) => {
    const s = scores[byId.get(item.id).level]
    s.total++
    const choice = answers[i]
    if (Number.isInteger(choice) && item.order[choice] === 0) s.hits++
  })
  return { scores, level: assignLevel(scores) }
}

// B1 exige también tener A2: acertar solo lo difícil suele ser suerte
export function assignLevel(scores) {
  const has = (l) => scores[l].total > 0 && scores[l].hits / scores[l].total >= PASS - 1e-9
  if (!has('A2')) return 'A1'
  return has('B1') ? 'B1' : 'A2'
}
