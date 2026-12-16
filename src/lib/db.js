// Datos de la plataforma en la nube (Supabase): videos, tarjetas, palabras y puntajes.
// Así lo que sube el profe se ve en cualquier celular o computadora.
// Las reglas de seguridad están en supabase/schema.sql.
import { supabase } from './supabase'

const BUCKET = 'videos'

// Mensaje entendible para cualquier error al guardar o leer
export function storageErrorMessage(err) {
  const msg = String(err?.message || err || '')
  if (!navigator.onLine || /fetch|network|NetworkError/i.test(msg)) {
    return 'No hay conexión a internet. Revisa el wifi o los datos y vuelve a intentar.'
  }
  if (err?.code === '42501' || /row-level security|permission denied/i.test(msg)) {
    return 'Tu sesión de profe terminó o esta cuenta no tiene permiso. Sal y vuelve a entrar.'
  }
  if (/maximum allowed size|payload too large|413/i.test(msg)) {
    return 'El archivo es demasiado grande (máximo 50 MB).'
  }
  return `Algo salió mal con el servidor. Intenta otra vez.${msg ? ` (${msg})` : ''}`
}

export const newId = () => crypto.randomUUID()
const isUuid = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || '')

// Fila de la base de datos → objeto que usa la app
function fromRow(r) {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    source: r.source,
    youtubeId: r.youtube_id || '',
    filePath: r.file_path || '',
    start: Number(r.start_sec),
    end: Number(r.end_sec),
    lines: r.lines || [],
    vocab: r.vocab || [],
    transcriptEn: r.transcript_en || '',
    transcriptEs: r.transcript_es || '',
    published: r.published,
    createdAt: Date.parse(r.created_at),
  }
}

// Objeto de la app → fila de la base de datos
function toRow(v) {
  return {
    id: v.id,
    title: v.title,
    description: v.description || '',
    source: v.source,
    youtube_id: v.source === 'youtube' ? v.youtubeId || null : null,
    file_path: v.source === 'mp4' ? v.filePath || null : null,
    start_sec: v.start,
    end_sec: v.end,
    lines: v.lines || [],
    vocab: v.vocab || [],
    transcript_en: v.transcriptEn || '',
    transcript_es: v.transcriptEs || '',
    published: Boolean(v.published),
  }
}

// Alumnos: solo los publicados. Profe (mine = true): todos los suyos, también borradores.
export async function listVideos({ mine = false } = {}) {
  let q = supabase.from('videos').select('*').order('created_at', { ascending: false })
  if (mine) q = q.eq('owner_id', teacher.userId)
  else q = q.eq('published', true)
  const { data, error } = await q
  if (error) throw error
  return data.map(fromRow)
}

export async function getVideo(id) {
  if (!isUuid(id)) return null
  const { data, error } = await supabase.from('videos').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data ? fromRow(data) : null
}

export async function saveVideo(video) {
  const { error } = await supabase.from('videos').upsert(toRow(video))
  if (error) throw error
}

export async function deleteVideo(video) {
  const { error } = await supabase.from('videos').delete().eq('id', video.id)
  if (error) throw error
  if (video.filePath) await supabase.storage.from(BUCKET).remove([video.filePath])
}

// Sube el MP4 a la carpeta del profe y devuelve dónde quedó
export async function saveFile(id, file) {
  const ext = (file.name.match(/\.(mp4|webm|mov)$/i)?.[1] || 'mp4').toLowerCase()
  const path = `${teacher.userId}/${id}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    upsert: true,
    contentType: file.type || 'video/mp4',
  })
  if (error) throw error
  return path
}

export function getFileUrl(video) {
  if (!video?.filePath) return ''
  return supabase.storage.from(BUCKET).getPublicUrl(video.filePath).data.publicUrl
}

// ----- Alumno (sin cuenta: su nombre y su mejor puntaje quedan en su dispositivo) -----
export const student = {
  get name() { return localStorage.getItem('ev-student') || '' },
  set name(v) { localStorage.setItem('ev-student', v) },
  best(videoId) { return JSON.parse(localStorage.getItem(`ev-best-${videoId}`) || 'null') },
  saveScore(videoId, score, total) {
    const prev = this.best(videoId)
    if (!prev || score / total > prev.score / prev.total) {
      localStorage.setItem(`ev-best-${videoId}`, JSON.stringify({ score, total }))
    }
    // También se guarda en la nube para que el profe lo vea (si falla, el juego sigue igual)
    supabase.from('scores')
      .insert({ video_id: videoId, student_name: this.name.slice(0, 24), hits: score, total })
      .then(({ error }) => { if (error) console.warn('No se guardó el puntaje:', error.message) })
  },
}

// ----- Profe (cuenta con correo y contraseña creada en Supabase) -----
const SESSION_MS = 30 * 60_000 // sin usar el panel 30 min → se cierra solo
let state = { userId: '', name: '' }

export const teacher = {
  get userId() { return state.userId },
  get name() { return state.name },

  // Al abrir la app: recupera la sesión guardada (si sigue activa)
  async init() {
    try {
      const { data } = await supabase.auth.getSession()
      const user = data.session?.user
      if (!user || !sessionStorage.getItem('ev-teacher')) return
      const name = await teacherName(user.id)
      if (name != null) state = { userId: user.id, name }
    } catch {
      // Sin internet: la app abre igual, el profe entrará cuando haya conexión
    }
  },

  // Devuelve '' si entró, o el mensaje de error
  async login(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      if (/invalid login credentials/i.test(error.message)) return 'Correo o contraseña incorrectos.'
      if (/rate limit|too many/i.test(error.message)) return 'Demasiados intentos. Espera un momento.'
      return storageErrorMessage(error)
    }
    let name
    try { name = await teacherName(data.user.id) } catch (err) { return storageErrorMessage(err) }
    if (name == null) {
      await supabase.auth.signOut()
      return 'Esta cuenta no tiene permiso de profe.'
    }
    state = { userId: data.user.id, name }
    sessionStorage.setItem('ev-teacher', String(Date.now()))
    return ''
  },

  get loggedIn() {
    const last = Number(sessionStorage.getItem('ev-teacher') || 0)
    if (!state.userId || !last || Date.now() - last > SESSION_MS) {
      if (state.userId || last) this.logout()
      return false
    }
    sessionStorage.setItem('ev-teacher', String(Date.now()))
    return true
  },

  logout() {
    const wasIn = Boolean(state.userId)
    state = { userId: '', name: '' }
    sessionStorage.removeItem('ev-teacher')
    if (wasIn) supabase.auth.signOut().catch(() => {})
  },
}

// Nombre del profe, o null si la cuenta no está en la tabla de profes
async function teacherName(userId) {
  const { data, error } = await supabase.from('teachers').select('name').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data ? data.name : null
}

// ----- Videos que quedaron guardados solo en este navegador (versión anterior) -----
function openLocal() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    const req = indexedDB.open('english-videos', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('videos', { keyPath: 'id' })
      req.result.createObjectStore('files', { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => resolve(null)
  })
}

function localRun(db, store, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode)
    const req = fn(tx.objectStore(store))
    tx.oncomplete = () => resolve(req?.result)
    tx.onerror = () => reject(tx.error)
  })
}

// Solo los que tienen tarjetas (el demo vacío no cuenta)
export async function listLocalVideos() {
  try {
    const db = await openLocal()
    if (!db) return []
    const all = await localRun(db, 'videos', 'readonly', (s) => s.getAll())
    return all.filter((v) => v.lines?.length)
  } catch {
    return []
  }
}

// Copia un video de este navegador a la nube y lo quita de aquí
export async function uploadLocalVideo(v) {
  const db = await openLocal()
  const id = newId()
  let filePath = ''
  if (v.source === 'mp4') {
    const rec = await localRun(db, 'files', 'readonly', (s) => s.get(v.id))
    if (!rec?.blob) throw new Error(`"${v.title}" no tiene su archivo de video en este equipo.`)
    filePath = await saveFile(id, new File([rec.blob], `${id}.mp4`, { type: rec.blob.type || 'video/mp4' }))
  }
  await saveVideo({
    ...v,
    id,
    filePath,
    title: String(v.title || 'Sin título').slice(0, 80),
    description: String(v.description || '').slice(0, 120),
    end: Math.min(v.end, v.start + 300),
  })
  await localRun(db, 'files', 'readwrite', (s) => s.delete(v.id))
  await localRun(db, 'videos', 'readwrite', (s) => s.delete(v.id))
}
