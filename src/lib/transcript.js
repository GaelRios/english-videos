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

function parseYouTube(raw) {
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

export function parseTranscript(raw) {
  const text = String(raw ?? '').replace(/^﻿/, '').replace(/\r/g, '')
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
