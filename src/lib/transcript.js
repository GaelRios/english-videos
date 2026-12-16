/**
 * Lee subtítulos reales de un video. Acepta:
 *  - La transcripción copiada de YouTube ("Mostrar transcripción"): líneas "0:03" seguidas del texto
 *  - Archivos .srt y .vtt (tiempos "00:00:03,000 --> 00:00:05,500")
 * Devuelve [{ start, end, text }] en segundos, ordenado por tiempo. No inventa ni cambia texto:
 * solo quita marcas como [Música] o ♪ que no son diálogo.
 */

const STAMP = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/
const STAMP_WITH_TEXT = /^((?:\d{1,2}:)?\d{1,2}:\d{2})\s+(.+)$/
// YouTube a veces copia también la versión "para lectores de pantalla" del tiempo
const SPOKEN_TIME = /^\d+\s+(segundos?|seconds?|minutos?|minutes?|horas?|hours?)\b/i
// Textos de los botones del panel de YouTube que se cuelan al copiar
const PANEL_UI = /^(sincronizar con el tiempo del video|sync to video time|transcripci[oó]n|transcript|buscar en (el video|la transcripci[oó]n)|search (in video|transcript)|cerrar|close|mostrar transcripci[oó]n|show transcript)$/i

function toSeconds(stamp) {
  const m = stamp.trim().match(STAMP)
  if (!m) return null
  const [, h, mm, ss, ms] = m
  return (Number(h || 0) * 3600) + Number(mm) * 60 + Number(ss) + (ms ? Number(ms.padEnd(3, '0')) / 1000 : 0)
}

export function cleanText(text) {
  return text
    .replace(/<[^>]+>/g, ' ') // etiquetas de .vtt (<c>, <i>, <00:00:01.000>)
    .replace(/\{\\[^}]*\}/g, ' ') // marcas de posición {\an8}
    .replace(/\[[^\]]*\]/g, ' ') // [Música], [Applause]
    .replace(/[♪♫]/g, ' ')
    .replace(/^\s*>>\s*/, '') // cambio de persona en subtítulos automáticos
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseTimed(raw) {
  const cues = []
  for (const block of raw.split(/\n\s*\n/)) {
    const rows = block.split('\n').map((r) => r.trim()).filter(Boolean)
    const at = rows.findIndex((r) => r.includes('-->'))
    if (at < 0) continue
    const [a, b] = rows[at].split('-->').map((s) => s.trim().split(/\s+/)[0])
    const start = toSeconds(a)
    const end = toSeconds(b)
    if (start == null) continue
    const text = cleanText(rows.slice(at + 1).join(' '))
    if (text) cues.push({ start, end, text })
  }
  return cues
}

/**
 * Formato que da YouTube al copiar su panel de transcripción (o la página entera con Ctrl+A):
 * cada frase en una línea, con el tiempo, el tiempo "leído" y el texto pegados:
 *   "0:077 segundosMy scans are…"  →  0:07 · "7 segundos" · "My scans are…"
 *   "1:051 minuto y 5 segundosHello" →  1:05 · "1 minuto y 5 segundos" · "Hello"
 * Devuelve { start, text } o null si la línea no es una frase del panel.
 */
const UNIT = /^(\d+)\s+(horas?|hours?|minutos?|minutes?|segundos?|seconds?)/
const JOIN = /^(?:,\s*|\s+y\s+|\s+and\s+|\s+)(?=\d+\s+(?:horas?|hours?|minutos?|minutes?|segundos?|seconds?))/

function parsePanelLine(row) {
  const m = row.match(/^((?:\d{1,2}:)?\d{1,2}:\d{2})\s*(?=\d+\s+(?:horas?|hours?|minutos?|minutes?|segundos?|seconds?))/)
  if (!m) return null
  const start = toSeconds(m[1])
  if (start == null) return null
  let rest = row.slice(m[0].length)
  let units = 0
  for (;;) {
    const u = rest.match(UNIT)
    if (!u) break
    let used = u[0].length
    // "1 second" + "so…" no debe leerse como "1 seconds" + "o…"
    if (u[1] === '1' && u[2].endsWith('s')) used -= 1
    rest = rest.slice(used)
    units++
    const j = rest.match(JOIN)
    if (!j) break
    rest = rest.slice(j[0].length)
  }
  if (!units) return null
  return { start, text: cleanText(rest) }
}

function parseYouTube(raw) {
  // Si viene del panel copiado (una frase por línea, con el tiempo pegado), se usan solo esas líneas:
  // así se ignora todo lo demás de la página (títulos, duraciones de otros videos, comentarios…)
  const rowsAll = raw.split('\n').map((r) => r.trim()).filter(Boolean)
  const panel = rowsAll.map(parsePanelLine).filter(Boolean)
  if (panel.length >= 2) return panel.filter((c) => c.text).map((c) => ({ ...c, end: null }))

  const cues = []
  let current = null
  const close = () => {
    if (current) {
      const text = cleanText(current.parts.join(' '))
      if (text) cues.push({ start: current.start, end: null, text })
    }
    current = null
  }
  for (const row of raw.split('\n').map((r) => r.trim())) {
    if (!row) continue
    const start = toSeconds(row)
    if (start != null) { close(); current = { start, parts: [] }; continue }
    const inline = row.match(STAMP_WITH_TEXT)
    if (inline && toSeconds(inline[1]) != null) { close(); current = { start: toSeconds(inline[1]), parts: [inline[2]] }; continue }
    if (SPOKEN_TIME.test(row) || PANEL_UI.test(row)) continue
    if (current) current.parts.push(row) // el texto antes del primer tiempo (títulos del panel) se ignora
  }
  close()
  return cues
}

const UNIT_WORD = '(?:horas?|hours?|minutos?|minutes?|segundos?|seconds?)'

/**
 * Según el navegador, YouTube copia el tiempo "leído" partido en varias líneas:
 *   "0:4747\nsegundos‘I like…"  o  "0:47\n47\nsegundos\nI like…"
 * Aquí se vuelve a juntar para que quede "0:4747 segundos‘I like…" (una frase por línea).
 */
function joinSplitPanelLines(text) {
  return text
    // número y unidad separados: "47\nsegundos" → "47 segundos"
    .replace(new RegExp(`(\\d)[ \\t]*\\n[ \\t]*(?=${UNIT_WORD})`, 'g'), '$1 ')
    // "1 minuto y\n5 segundos" / "1 minute,\n5 seconds" → en una línea
    .replace(new RegExp(`(${UNIT_WORD})(,|\\s+y|\\s+and)?[ \\t]*\\n[ \\t]*(?=(?:y\\s+|and\\s+)?\\d+\\s+${UNIT_WORD})`, 'g'), '$1$2 ')
    // tiempo solo en su línea seguido del número leído: "0:47\n47 segundos" → "0:4747 segundos"
    .replace(new RegExp(`^((?:\\d{1,2}:)?\\d{1,2}:\\d{2})[ \\t]*\\n[ \\t]*(?=\\d+\\s+${UNIT_WORD})`, 'gm'), '$1')
    // unidad sola al final de la línea y el texto en la siguiente: "47 segundos\nI like" → "47 segundosI like"
    .replace(new RegExp(`^((?:\\d{1,2}:)?\\d{1,2}:\\d{2}\\d+\\s+${UNIT_WORD}(?:(?:,\\s*|\\s+y\\s+|\\s+and\\s+|\\s+)\\d+\\s+${UNIT_WORD})*)[ \\t]*\\n[ \\t]*(?!(?:\\d{1,2}:)?\\d{1,2}:\\d{2})`, 'gm'), '$1')
}

export function parseTranscript(raw) {
  const text = joinSplitPanelLines(String(raw ?? '').replace(/^﻿/, '').replace(/\r/g, '').replace(/ /g, ' '))
  if (!text.trim()) return []
  const cues = (text.includes('-->') ? parseTimed(text) : parseYouTube(text)).sort((a, b) => a.start - b.start)
  // Si un subtítulo no trae final, termina donde empieza el siguiente
  return cues.map((c, i) => ({ ...c, end: c.end ?? cues[i + 1]?.start ?? null }))
}

/**
 * Une la transcripción en inglés con la de español (si la hay) dentro del tramo elegido.
 * Cada frase en inglés toma el texto en español que suena en el mismo momento del video.
 * Si no hay español para ese momento, queda vacío: la app no traduce por su cuenta.
 */
export function buildLines(enCues, esCues, from, to) {
  // Frases que empiezan en el mismo momento se muestran juntas, como en el video
  const inRange = []
  for (const c of enCues) {
    if (c.start < from || c.start >= to) continue
    const prev = inRange[inRange.length - 1]
    if (prev && Math.abs(prev.start - c.start) < 0.05) inRange[inRange.length - 1] = { ...prev, text: `${prev.text} ${c.text}`, end: c.end ?? prev.end }
    else inRange.push(c)
  }
  return inRange.map((c, i) => {
    const end = Math.min(inRange[i + 1]?.start ?? c.end ?? to, to)
    const es = esCues
      .filter((s) => s.start >= c.start - 0.75 && s.start < end - 0.75)
      .map((s) => s.text)
      .join(' ')
    return { start: Math.round(c.start * 10) / 10, en: c.text, es }
  })
}

// ----- Palabras importantes del video -----
const STOP = new Set(`a about above after again against all also am an and any are aren't as at be because been before being
below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from
further get gets got gonna gotta had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself him
himself his how how's i i'd i'll i'm i've if in into is isn't it it's its itself just let let's like me more most mustn't my
myself no nor not now of off oh ok okay on once only or other ought our ours ourselves out over own really right same shan't she
she'd she'll she's should shouldn't so some such than that that's the their theirs them themselves then there there's these they
they'd they'll they're they've this those through to too under until up uh um us very wanna was wasn't we we'd we'll we're we've
well were weren't what what's when when's where where's which while who who's whom why why's will with won't would wouldn't yeah
yes you you'd you'll you're you've your yours yourself yourselves hey hi go going come one two thing things way back know see
look said say says want make made take`.split(/\s+/))

/** Palabras con más peso del video: se repiten, son largas y no son de relleno ("the", "and"...). */
export function importantWords(lines, max = 10) {
  const count = new Map()
  for (const l of lines) {
    for (const token of (l.en ?? '').split(/\s+/)) {
      const word = token.replace(/^[^A-Za-z]+|[^A-Za-z']+$/g, '')
      if (!/^[A-Za-z][A-Za-z']*$/.test(word)) continue
      const key = word.toLowerCase()
      if (key.length < 3 || STOP.has(key) || key.endsWith("'s")) continue
      const prev = count.get(key)
      count.set(key, { word: prev?.word ?? key, n: (prev?.n ?? 0) + 1 })
    }
  }
  return [...count.values()]
    .sort((a, b) => (b.n - a.n) || (b.word.length - a.word.length))
    .slice(0, max)
    .map((x) => x.word)
}
