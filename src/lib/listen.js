// Escucha todo el audio con Whisper y devuelve las palabras con su tiempo.
import { RATE, splitAtSilence } from './split.js'

// A veces Whisper deja de escribir antes de que acabe el tramo. Si queda audio después
// de la última palabra, se vuelve a escuchar desde ahí.
const LEFT = 1.5 // segundos sin escribir al final que ya cuentan como "se saltó algo"

export async function transcribe(listen, audio, onProgress = () => {}) {
  const words = []
  const total = audio.length / RATE
  for (const part of splitAtSilence(audio)) {
    let from = 0 // segundos dentro del tramo
    const length = part.audio.length / RATE
    for (let tries = 0; tries < 6 && length - from > LEFT; tries++) {
      onProgress((part.start + from) / total)
      const piece = part.audio.subarray(Math.round(from * RATE))
      const { chunks } = await listen(piece, { return_timestamps: 'word' })
      const found = chunks
        .filter((c) => c.text.trim())
        .map(({ text, timestamp: [start, end] }) => ({ text: text.trim(), start: part.start + from + start, end: part.start + from + (end ?? start + 0.4) }))
      if (found.length === 0) break
      words.push(...found)
      const last = found.at(-1).end - part.start
      if (last <= from + 0.5) break // no avanzó
      from = last + 0.05
    }
  }
  return words
}
