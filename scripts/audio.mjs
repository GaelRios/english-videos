// Graba con voces naturales (Kokoro, modelo abierto que corre en esta computadora) los audios del examen
// y de las lecturas iniciales. Uso: node scripts/audio.mjs   (necesita ffmpeg; la primera vez descarga ~90 MB)
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { KokoroTTS } from 'kokoro-js'
import { STARTER } from '../functions/content/starter.js'
import { BANK } from '../functions/placement/bank.js'

// Una voz distinta por pregunta, para que el examen suene a personas diferentes
const VOICE = {
  'a1-l1': 'am_michael', 'a1-l2': 'af_heart', 'a1-l3': 'bm_george',
  'a2-l1': 'af_bella', 'a2-l2': 'am_michael', 'a2-l3': 'bf_emma', 'a2-l4': 'am_fenrir',
  'b1-l1': 'bm_george', 'b1-l2': 'af_heart', 'b1-l3': 'bf_emma', 'b1-l4': 'am_michael',
}

const mapFile = new URL('../functions/placement/audio.json', import.meta.url)
const old = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, 'utf8')) : {}
const map = {}
const jobs = []
for (const x of BANK.filter((b) => b.script)) {
  map[x.id] = randomBytes(8).toString('hex') // nombre nuevo: el navegador no reutiliza el audio anterior
  jobs.push({ text: x.script, voice: VOICE[x.id] ?? 'af_heart', out: `public/audio/${map[x.id]}.mp3` })
}
mkdirSync('functions/content/audio', { recursive: true })
for (const lesson of STARTER.filter((l) => l.passage)) {
  jobs.push({ text: lesson.passage, voice: lesson.voice, out: `functions/content/audio/${lesson.id}.mp3`, speed: 0.92 })
}

const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
  dtype: 'q8', device: 'cpu', revision: '1939ad2a8e416c0acfeecc08a694d14ef25f2231',
})
// La voz corta los textos largos: se genera frase por frase y se unen con una pausa corta
async function speak(text, voice, speed) {
  // Corta después de . ! ? pero no en títulos como Mr. o Dr.
  const parts = text.split(/(?<!\b(?:Mr|Mrs|Ms|Dr|St)\.)(?<=[.!?]["”’]?)\s+/).map((x) => x.trim()).filter(Boolean)
  const chunks = []
  let rate = 24000
  for (const part of parts) {
    const audio = await tts.generate(part, { voice, speed })
    rate = audio.sampling_rate
    chunks.push(audio.audio, new Float32Array(Math.round(rate * 0.3)))
  }
  const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const c of chunks) { all.set(c, at); at += c.length }
  return { samples: all, rate }
}
function wavFile({ samples, rate }) {
  const out = Buffer.alloc(44 + samples.length * 2)
  out.write('RIFF', 0); out.writeUInt32LE(36 + samples.length * 2, 4); out.write('WAVEfmt ', 8)
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(rate, 24)
  out.writeUInt32LE(rate * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((v, i) => out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), 44 + i * 2))
  return out
}

const dir = mkdtempSync(join(tmpdir(), 'academy-'))
for (const [i, job] of jobs.entries()) {
  const wav = join(dir, `${i}.wav`)
  writeFileSync(wav, wavFile(await speak(job.text, job.voice, job.speed ?? 1)))
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-map_metadata', '-1', '-ac', '1', '-b:a', '64k', job.out])
  console.log(`${i + 1}/${jobs.length} ${job.out}`)
}
rmSync(dir, { recursive: true })
writeFileSync(mapFile, `${JSON.stringify(map, null, 2)}\n`)
for (const name of Object.values(old)) rmSync(`public/audio/${name}.mp3`, { force: true })
console.log('Listo')
