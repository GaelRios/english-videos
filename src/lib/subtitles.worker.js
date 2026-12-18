// Escucha el audio y traduce, todo dentro de la computadora de la profe: el audio no se manda a ningún servicio.
// La primera vez descarga los modelos (unos 500 MB con tarjeta gráfica) y el navegador los guarda.
import { pipeline } from '@huggingface/transformers'
import { wordsToCards } from './cards.js'
import { transcribe } from './listen.js'

const say = (step, value) => self.postMessage({ step, value })

// Avance de descarga sumando todos los archivos
function downloads() {
  const files = new Map()
  return (e) => {
    if (e.status !== 'progress') return
    files.set(e.file, [e.loaded, e.total])
    let loaded = 0
    let total = 0
    for (const [l, t] of files.values()) { loaded += l; total += t }
    say('download', loaded / total)
  }
}

self.onmessage = async ({ data: audio }) => {
  try {
    const progress_callback = downloads()
    // Con tarjeta gráfica es mucho más rápido; si no hay, usa el procesador
    // Con tarjeta gráfica usa el modelo "small" (más preciso con ruido); sin ella, "base" (más rápido)
    const adapter = await navigator.gpu?.requestAdapter().catch(() => null)
    const half = adapter?.features.has('shader-f16')
    const listen = adapter
      ? await pipeline('automatic-speech-recognition', 'onnx-community/whisper-small.en_timestamped', {
        revision: '8085393831131554ad978a4e438295a734d3d2c0', progress_callback,
        device: 'webgpu', dtype: { encoder_model: half ? 'fp16' : 'fp32', decoder_model_merged: 'q4' },
      })
      : await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en_timestamped', {
        revision: 'fa239a41836c3305f6beec180e5940f3823ff5b8', progress_callback, device: 'wasm', dtype: 'q8',
      })
    const translate = await pipeline('translation', 'Xenova/opus-mt-en-es', {
      revision: '4b002a4c7edd54a7ced58877258b87f7efd3f892', progress_callback, device: 'wasm', dtype: 'q8',
    })

    // Tramos cortados en los silencios; si Whisper se salta el final de un tramo, se vuelve a escuchar
    const words = await transcribe(listen, audio, (v) => say('listen', v))
    const cards = wordsToCards(words)
    for (const [i, card] of cards.entries()) {
      say('translate', i / cards.length)
      const [{ translation_text: es }] = await translate(card.en)
      card.es = es
    }
    say('done', cards)
  } catch (err) {
    say('error', String(err?.message ?? err))
  }
}
