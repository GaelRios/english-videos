// Listas de palabras y oraciones para los juegos. La profe las escribe; aquí se revisan antes de guardar.
export const GAMES = ['match', 'rain', 'builder', 'listen']
const LEVELS = ['A1', 'A2', 'B1']

const clean = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '').slice(0, max + 1)

export function parseDeck(data) {
  const fail = (field) => { throw new Error(field) }
  if (!LEVELS.includes(data?.level)) fail('level')
  const title = clean(data.title, 60)
  if (title.length < 2 || title.length > 60) fail('title')
  if (typeof data.published !== 'boolean') fail('published')
  const pairs = (list, max, min, maxItems) => {
    if (!Array.isArray(list) || list.length < min || list.length > maxItems) return null
    const out = list.map((x) => ({ en: clean(x?.en, max), es: clean(x?.es, max) }))
    if (out.some((x) => !x.en || !x.es || x.en.length > max || x.es.length > max)) return null
    if (new Set(out.map((x) => x.en.toLowerCase())).size !== out.length) return null
    return out
  }
  const words = pairs(data.words, 40, 6, 60)
  if (!words) fail('words')
  const sentences = pairs(data.sentences ?? [], 120, 0, 40)
  if (!sentences || sentences.some((s) => s.en.split(' ').length < 3 || s.en.split(' ').length > 14)) fail('sentences')
  return { title, level: data.level, published: data.published, words, sentences }
}

// El navegador manda los puntos del juego; se aceptan solo si son posibles
export function parseScore(data) {
  if (!GAMES.includes(data?.game)) throw new Error('game')
  if (!Number.isInteger(data.score) || data.score < 0 || data.score > 5000) throw new Error('score')
  return { game: data.game, score: data.score }
}
