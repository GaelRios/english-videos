// Convierte palabras con tiempo en tarjetas cortas: una idea por tarjeta.
const MAX_WORDS = 14
const PAUSE = 1 // segundos de silencio que separan dos tarjetas
const SHORT_PAUSE = 0.3
const ABBREVIATION = /^(mr|mrs|ms|dr|st|vs|[ap]\.m|[a-z])\.$/i

export function wordsToCards(raw) {
  // El reconocimiento de voz a veces deja una palabra sin tiempo o con un tiempo que va hacia atrás
  let last = 0
  const words = raw.filter((w) => w?.text?.trim() && Number.isFinite(w.start)).map((w) => {
    const start = Math.max(w.start, last, 0)
    last = start
    return { ...w, start, end: Number.isFinite(w.end) && w.end > start ? w.end : start + 0.3 }
  })
  const groups = []
  let group = []
  const close = () => { if (group.length) groups.push(group); group = [] }
  for (const [i, w] of words.entries()) {
    group.push(w)
    const next = words[i + 1]
    const ends = /[.?!]["”’]?$/.test(w.text) && !ABBREVIATION.test(w.text)
    // A veces falta el punto: una pausa corta seguida de mayúscula también empieza oración ("great | When")
    const newSentence = next && /^[A-Z]/.test(next.text) && !/^I\b/.test(next.text) && !/[,;:]$/.test(w.text) && next.start - w.end > SHORT_PAUSE
    if (!next || ends || newSentence || next.start - w.end > PAUSE) close()
  }
  close()
  return groups.flatMap(split).map((g) => ({
    start: round(g[0].start),
    end: round(Math.max(g.at(-1).end, g[0].start + 0.5)),
    en: g.map((w) => w.text).join(' '),
    es: '',
    // Cuándo empieza cada palabra, en centésimas desde el inicio de la tarjeta (para iluminarla al decirla)
    w: g.map((w) => Math.max(0, Math.round((w.start - g[0].start) * 100))),
  }))
}

const round = (n) => Math.round(n * 100) / 100

// Antes de guardar: textos sin espacios de más, tiempos en orden y cada tarjeta dura algo
export function tidyCards(cards) {
  let last = 0
  return cards.map(({ key, ...c }) => {
    const start = round(Math.max(Number.isFinite(c.start) ? c.start : last, last, 0))
    last = start
    const end = round(Number.isFinite(c.end) && c.end > start ? c.end : start + 2)
    const card = { ...c, start, end, en: c.en.trim().replace(/\s+/g, ' '), es: c.es.trim().replace(/\s+/g, ' ') }
    if (card.w && card.w.length !== card.en.split(' ').length) delete card.w
    return card
  })
}

// Una oración larga se parte en la coma más cercana al centro o, si no hay, antes de una palabra de enlace
function split(g) {
  if (g.length <= MAX_WORDS) return [g]
  const middle = g.length / 2
  const best = (ok) => g.map((_, i) => i).filter((i) => i >= 3 && i <= g.length - 3 && ok(i))
    .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0]
  const at = best((i) => /[,;:]$/.test(g[i - 1].text))
    ?? best((i) => /^(and|but|or|so|because|when|while|if|that|which|who|where|then|to|with|for)$/i.test(g[i].text))
    ?? Math.floor(middle)
  return [...split(g.slice(0, at)), ...split(g.slice(at))]
}

// Palabra que se está diciendo dentro de una tarjeta (-1 si no hay tiempos)
export function wordAt(card, time) {
  if (!card.w) return -1
  const t = (time - card.start) * 100
  let i = -1
  while (i + 1 < card.w.length && card.w[i + 1] <= t + 5) i++
  return i
}

// Tarjeta que toca en un momento del video: la última que ya empezó
export function cardAt(cards, time) {
  let lo = 0
  let hi = cards.length
  while (lo < hi) { const mid = (lo + hi) >> 1; if (cards[mid].start <= time + 0.05) lo = mid + 1; else hi = mid }
  return lo - 1
}
