// Saca el sonido de un video como audio mono a 16 kHz (lo que necesita Whisper).
// Videos chicos: el navegador lo decodifica de una vez. Películas (MP4 grandes): se lee por partes,
// sin cargar todo el archivo en memoria.
import { createFile, MP4BoxBuffer } from 'mp4box'
import { RATE } from './split.js'

export const SMALL_MB = 300
const SLICE = 8 * 1024 * 1024

export async function readAudio(file, onProgress = () => {}) {
  if (file.size <= SMALL_MB * 1024 * 1024) {
    let audio
    try {
      audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer())
    } catch {
      throw new Error('audio')
    }
    const out = new Float32Array(audio.length)
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const data = audio.getChannelData(c)
      for (let i = 0; i < out.length; i++) out[i] += data[i] / audio.numberOfChannels
    }
    return out
  }
  if (typeof AudioDecoder === 'undefined') throw new Error('browser')
  return readMp4(file, onProgress)
}

export async function readMp4(file, onProgress = () => {}) {
  const mp4 = createFile()
  let info
  let failed = null
  mp4.onReady = (i) => { info = i }
  mp4.onError = () => { failed = new Error('bigformat') }

  // 1) Leer hasta encontrar la descripción del archivo (puede estar al principio o al final)
  let pos = 0
  while (!info && !failed && pos < file.size) {
    const buffer = await file.slice(pos, pos + SLICE).arrayBuffer()
    pos = mp4.appendBuffer(MP4BoxBuffer.fromArrayBuffer(buffer, pos))
  }
  if (failed || !info) throw new Error('bigformat')
  const track = info.audioTracks[0]
  if (!track) throw new Error('audio')
  const entry = mp4.getTrackById(track.id).mdia.minf.stbl.stsd.entries[0]
  const description = entry.esds?.esd?.descs?.[0]?.descs?.[0]?.data
  const config = { codec: track.codec, sampleRate: track.audio.sample_rate, numberOfChannels: track.audio.channel_count, ...(description && { description }) }
  if (!(await AudioDecoder.isConfigSupported(config).catch(() => ({}))).supported) throw new Error('audio')

  // 2) Decodificar por partes y bajar a 16 kHz mono sobre la marcha
  const seconds = track.duration / track.timescale
  const out = new Float32Array(Math.ceil((seconds + 2) * RATE))
  let written = 0
  const resample = resampler(config.sampleRate, RATE)
  const decoder = new AudioDecoder({
    output: (data) => {
      const frames = data.numberOfFrames
      const mono = new Float32Array(frames)
      const plane = new Float32Array(frames)
      for (let c = 0; c < data.numberOfChannels; c++) {
        data.copyTo(plane, { planeIndex: c, format: 'f32-planar' })
        for (let i = 0; i < frames; i++) mono[i] += plane[i] / data.numberOfChannels
      }
      data.close()
      const part = resample(mono)
      const room = Math.min(part.length, out.length - written)
      out.set(part.subarray(0, room), written)
      written += room
    },
    error: () => { failed = new Error('audio') },
  })
  decoder.configure(config)
  mp4.onSamples = (id, _user, samples) => {
    for (const s of samples) {
      decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: (s.cts * 1e6) / s.timescale, duration: (s.duration * 1e6) / s.timescale, data: s.data }))
    }
    mp4.releaseUsedSamples(id, samples.at(-1).number + 1)
  }
  mp4.setExtractionOptions(track.id, null, { nbSamples: 400 })
  mp4.start()
  pos = mp4.seek(0, true).offset
  while (pos < file.size && !failed) {
    const buffer = await file.slice(pos, pos + SLICE).arrayBuffer()
    pos = mp4.appendBuffer(MP4BoxBuffer.fromArrayBuffer(buffer, pos), pos + SLICE >= file.size)
    await decoder.flush()
    onProgress(Math.min(1, pos / file.size))
  }
  mp4.flush()
  await decoder.flush()
  decoder.close()
  if (failed) throw failed
  return out.subarray(0, written)
}

// Cambia la frecuencia por bloques: cada muestra nueva es el promedio de las originales que cubre
function resampler(from, to) {
  const ratio = from / to
  let next = 0 // posición (en muestras originales) de la siguiente muestra nueva
  let seen = 0 // muestras originales ya recibidas antes de este bloque
  let tail = new Float32Array(0)
  return (block) => {
    const data = new Float32Array(tail.length + block.length)
    data.set(tail)
    data.set(block, tail.length)
    const base = seen - tail.length
    const out = new Float32Array(Math.max(0, Math.ceil((base + data.length - next) / ratio)))
    let n = 0
    while (next + ratio <= base + data.length) {
      const a = Math.floor(next - base)
      const b = Math.max(a + 1, Math.floor(next + ratio - base))
      let sum = 0
      for (let i = a; i < b; i++) sum += data[i]
      out[n++] = sum / (b - a)
      next += ratio
    }
    seen += block.length
    tail = data.slice(Math.floor(next - base))
    return out.subarray(0, n)
  }
}
