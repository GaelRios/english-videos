// Corta el audio en tramos de menos de 30 s (lo que escucha Whisper de una vez), siempre en el momento
// más callado cerca del final de cada tramo. Así ninguna palabra queda partida entre dos tramos.
export const RATE = 16000
const FRAME = 320 // 20 ms
const MIN = 12 // segundos
const MAX = 28

export function splitAtSilence(audio, rate = RATE) {
  const frames = Math.floor(audio.length / FRAME)
  const energy = new Float32Array(frames)
  for (let f = 0; f < frames; f++) {
    let sum = 0
    for (let i = f * FRAME; i < (f + 1) * FRAME; i++) sum += audio[i] * audio[i]
    energy[f] = sum / FRAME
  }
  // Promedio en ventanas de 300 ms: un silencio corto entre sílabas no cuenta
  const WIN = 15
  const quiet = (f) => {
    let sum = 0
    for (let i = Math.max(0, f - 7); i < Math.min(frames, f + WIN - 7); i++) sum += energy[i]
    return sum
  }
  const perSecond = rate / FRAME
  const cuts = [0]
  let at = 0
  while (frames - at > MAX * perSecond) {
    let best = at + MAX * perSecond
    let bestValue = Infinity
    for (let f = at + MIN * perSecond; f <= at + MAX * perSecond; f++) {
      const value = quiet(f)
      if (value < bestValue) { bestValue = value; best = f }
    }
    at = best
    cuts.push(at)
  }
  cuts.push(frames)
  const parts = []
  for (let i = 0; i < cuts.length - 1; i++) {
    const end = i === cuts.length - 2 ? audio.length : cuts[i + 1] * FRAME
    parts.push({ start: (cuts[i] * FRAME) / rate, audio: audio.subarray(cuts[i] * FRAME, end) })
  }
  return parts
}
