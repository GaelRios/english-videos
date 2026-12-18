// Del archivo de video a las tarjetas: saca el audio y se lo pasa al "oído" (subtitles.worker.js).
import { readAudio } from './audio.js'

export const LIMIT_MB = { video: 300, movie: 2048 }

const PROBLEM = {
  type: 'That file is not a video. Choose an MP4 file.',
  size: 'That file is too big. The limit is 300 MB for videos and 2 GB for movies.',
  audio: 'We couldn’t read the sound of this video. Save it as MP4 and try again.',
  bigformat: 'Files over 300 MB must be MP4. Save the movie as MP4 and try again.',
  browser: 'For movies, use Chrome or Edge on a computer.',
  silent: 'We didn’t hear any English in this video. You can write the cards yourself.',
  engine: 'The subtitles didn’t finish. Check your internet and try again.',
}
export const problemText = (err) => PROBLEM[err?.message] ?? PROBLEM.engine

export function checkFile(file, kind = 'video') {
  if (!file.type.startsWith('video/')) throw new Error('type')
  if (file.size > LIMIT_MB[kind] * 1024 * 1024) throw new Error('size')
}

// Devuelve { done: promesa con las tarjetas, cancel() }. onStep recibe (paso, avance de 0 a 1).
export function makeCards(file, onStep) {
  let worker
  let stop
  const done = new Promise((resolve, reject) => {
    stop = () => { worker?.terminate(); reject(new Error('cancelled')) }
    run().catch(reject)
    async function run() {
      onStep('sound', 0)
      const samples = await readAudio(file, (v) => onStep('sound', v))
      worker = new Worker(new URL('./subtitles.worker.js', import.meta.url), { type: 'module' })
      worker.onerror = () => { worker.terminate(); reject(new Error('engine')) }
      worker.onmessage = ({ data: { step, value } }) => {
        if (step !== 'done' && step !== 'error') return onStep(step, value)
        worker.terminate()
        if (step === 'error') { console.error(value); reject(new Error('engine')) }
        else if (value.length === 0) reject(new Error('silent'))
        else resolve(value)
      }
      worker.postMessage(samples, [samples.buffer])
    }
  })
  return { done, cancel: () => stop() }
}
