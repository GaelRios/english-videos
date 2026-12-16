// Almacenamiento de la plataforma en el navegador (IndexedDB).
// Guarda los videos (datos + subtítulos + vocabulario) y los archivos MP4 subidos.
// Para usarlo entre varios dispositivos hay que cambiar estas funciones
// por un servidor (por ejemplo Supabase o Firebase); el resto de la app no cambia.
import demo from '../data/lesson.json'

const DB_NAME = 'english-videos'
let dbPromise = null

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        db.createObjectStore('videos', { keyPath: 'id' })
        db.createObjectStore('files', { keyPath: 'id' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    }).catch((err) => {
      dbPromise = null // permite reintentar
      throw err
    })
  }
  return dbPromise
}

async function run(store, mode, fn) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(store, mode)
      const req = fn(tx.objectStore(store))
      // Devuelve el resultado de la petición (undefined si no existe), nunca el objeto interno
      tx.oncomplete = () => resolve(req ? req.result : undefined)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error || new Error('Operación cancelada'))
    } catch (err) {
      reject(err)
    }
  })
}

// Mensaje entendible para errores de almacenamiento
export function storageErrorMessage(err) {
  if (err?.name === 'QuotaExceededError') return 'No hay espacio suficiente en este dispositivo. Libera espacio o usa un video más liviano.'
  return 'No se pudo usar el almacenamiento del navegador. Si estás en modo privado/incógnito, abre la app en una ventana normal.'
}

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

// El demo trae el video, pero NO subtítulos: el profe pega la transcripción real del video.
// Queda oculto para los alumnos hasta que tenga tarjetas.
const SEED_VERSION = '2'
const OLD_DEMO_FIRST_LINE = 'Look! A big robot!' // frases de ejemplo de la versión anterior

async function seedIfEmpty() {
  const seeded = localStorage.getItem('ev-seeded')
  if (seeded === SEED_VERSION) return
  if (!seeded) {
    const all = await run('videos', 'readonly', (s) => s.getAll())
    if (!all.length) {
      await run('videos', 'readwrite', (s) => s.put({ ...demo, id: 'demo', published: false, createdAt: Date.now() }))
    }
  } else {
    // Quita las frases de ejemplo del demo anterior (no eran los subtítulos reales del video)
    const old = await run('videos', 'readonly', (s) => s.get('demo'))
    if (old?.lines?.[0]?.en === OLD_DEMO_FIRST_LINE) {
      await run('videos', 'readwrite', (s) => s.put({ ...old, lines: [], vocab: [], transcriptEn: '', transcriptEs: '', published: false }))
    }
  }
  localStorage.setItem('ev-seeded', SEED_VERSION)
}

export async function listVideos() {
  await seedIfEmpty()
  const all = await run('videos', 'readonly', (s) => s.getAll())
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

export async function getVideo(id) {
  await seedIfEmpty()
  return run('videos', 'readonly', (s) => s.get(id))
}

export function saveVideo(video) {
  return run('videos', 'readwrite', (s) => s.put(video))
}

export async function deleteVideo(id) {
  await run('files', 'readwrite', (s) => s.delete(id))
  return run('videos', 'readwrite', (s) => s.delete(id))
}

export function saveFile(id, blob) {
  return run('files', 'readwrite', (s) => s.put({ id, blob }))
}

export async function getFileUrl(id) {
  const rec = await run('files', 'readonly', (s) => s.get(id))
  return rec?.blob ? URL.createObjectURL(rec.blob) : ''
}

// ----- Datos del alumno y del profe (en este dispositivo) -----
export const student = {
  get name() { return localStorage.getItem('ev-student') || '' },
  set name(v) { localStorage.setItem('ev-student', v) },
  best(videoId) { return JSON.parse(localStorage.getItem(`ev-best-${videoId}`) || 'null') },
  saveScore(videoId, score, total) {
    const prev = this.best(videoId)
    if (!prev || score / total > prev.score / prev.total) {
      localStorage.setItem(`ev-best-${videoId}`, JSON.stringify({ score, total }))
    }
  },
}

// El código del profe no se guarda tal cual, sino "revuelto" (hash).
// Ojo: sin servidor esto solo dificulta leerlo; la seguridad real llega con cuentas en un servidor.
function hashPin(pin) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  const s = `ev:${pin}`
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

// Migra el código guardado sin revolver por la versión anterior
if (typeof localStorage !== 'undefined' && localStorage.getItem('ev-pin') && !localStorage.getItem('ev-pin-hash')) {
  localStorage.setItem('ev-pin-hash', hashPin(localStorage.getItem('ev-pin')))
  localStorage.removeItem('ev-pin')
}

const SESSION_MS = 30 * 60_000
const MAX_TRIES = 5
const LOCK_MS = 60_000

export const teacher = {
  get hasPin() { return Boolean(localStorage.getItem('ev-pin-hash')) },
  setPin(pin) {
    localStorage.setItem('ev-pin-hash', hashPin(pin))
    localStorage.removeItem('ev-pin') // versión anterior guardaba el código sin revolver
  },
  // Devuelve 'ok', 'wrong' o los segundos que faltan si está bloqueado por muchos intentos
  check(pin) {
    const lockedUntil = Number(localStorage.getItem('ev-pin-lock') || 0)
    if (Date.now() < lockedUntil) return Math.ceil((lockedUntil - Date.now()) / 1000)
    if (hashPin(pin) === localStorage.getItem('ev-pin-hash')) {
      localStorage.removeItem('ev-pin-tries')
      return 'ok'
    }
    const tries = Number(localStorage.getItem('ev-pin-tries') || 0) + 1
    if (tries >= MAX_TRIES) {
      localStorage.setItem('ev-pin-lock', String(Date.now() + LOCK_MS))
      localStorage.removeItem('ev-pin-tries')
      return Math.ceil(LOCK_MS / 1000)
    }
    localStorage.setItem('ev-pin-tries', String(tries))
    return 'wrong'
  },
  // La sesión se cierra sola tras 30 minutos sin usar el panel (por si el profe olvida tocar "Salir")
  get loggedIn() {
    const last = Number(sessionStorage.getItem('ev-teacher') || 0)
    if (!last || Date.now() - last > SESSION_MS) { sessionStorage.removeItem('ev-teacher'); return false }
    sessionStorage.setItem('ev-teacher', String(Date.now()))
    return true
  },
  login() { sessionStorage.setItem('ev-teacher', String(Date.now())) },
  logout() { sessionStorage.removeItem('ev-teacher') },
}
