// Revisa lo que manda la pantalla de videos antes de guardarlo (sin Firebase, para poder probarlo solo).
export const VIDEO_LEVELS = ['A1', 'A2', 'B1']
export const KINDS = ['video', 'movie']
const MAX_CARDS = 3000
const MAX_BYTES = 900_000 // un documento de Firestore aguanta 1 MB

const clean = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '').slice(0, max + 1)

// Devuelve { video, cards } o lanza un Error con el nombre del campo malo
export function parseVideo(data) {
  const fail = (field) => { throw new Error(field) }
  const title = clean(data?.title, 100)
  if (title.length < 2 || title.length > 100) fail('title')
  if (!VIDEO_LEVELS.includes(data.level)) fail('level')
  const kind = data.kind ?? 'video'
  if (!KINDS.includes(kind)) fail('kind')
  if (typeof data.published !== 'boolean') fail('published')
  if (!Number.isFinite(data.duration) || data.duration <= 0 || data.duration > 6 * 3600) fail('duration')
  if (!Array.isArray(data.cards) || data.cards.length === 0 || data.cards.length > MAX_CARDS) fail('cards')
  let last = -1
  const cards = data.cards.map((c) => {
    const en = clean(c?.en, 300)
    const es = clean(c?.es, 300)
    if (!en || en.length > 300 || es.length > 300) fail('cards')
    if (!Number.isFinite(c.start) || !Number.isFinite(c.end) || c.start < 0 || c.end <= c.start || c.start < last) fail('cards')
    last = c.start
    const card = { start: c.start, end: c.end, en, es }
    // Tiempos de cada palabra: solo si coinciden con el texto (si la profe cambió las palabras, se quitan)
    const span = Math.round((c.end - c.start) * 100) + 100
    if (Array.isArray(c.w) && c.w.length === en.split(' ').length
      && c.w.every((t, i) => Number.isInteger(t) && t >= 0 && t <= span && (i === 0 || t >= c.w[i - 1]))) card.w = c.w
    return card
  })
  if (data.published && cards.some((c) => !c.es)) fail('spanish')
  // Películas muy largas: si no cabe, se guardan sin los tiempos de cada palabra
  if (JSON.stringify(cards).length > MAX_BYTES) cards.forEach((c) => delete c.w)
  if (JSON.stringify(cards).length > MAX_BYTES) fail('size')
  // Una película publicada necesita que la profe confirme que puede mostrarla
  const rights = kind === 'movie' && data.rights === true
  if (kind === 'movie' && data.published && !rights) fail('rights')
  return { video: { title, level: data.level, kind, ...(kind === 'movie' && { rights }), published: data.published, duration: data.duration }, cards }
}
