// Servidor de English Academy (Cloud Functions). Todo lo que se escribe en la base pasa por aquí.
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { defineString } from 'firebase-functions/params'
import { setGlobalOptions } from 'firebase-functions/v2'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { buildExam, DURATION_MS, GRACE_MS, grade, publicQuestion } from './placement/exam.js'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { STARTER_DECKS } from './content/decks.js'
import { STARTER } from './content/starter.js'
import { parseDeck, parseScore } from './decks.js'
import { parseLesson } from './lessons.js'
import { shuffle } from './placement/exam.js'
import { parseVideo } from './video.js'

initializeApp()
setGlobalOptions({ region: 'us-central1', maxInstances: 10 })
const db = getFirestore()
const auth = getAuth()

const CONSENT_VERSION = '2026-12-borrador'
const GRADES = ['1-secundaria', '2-secundaria', '3-secundaria', '1-prepa']
const MAX_STUDENTS = 6
// Correos de las profes. Firebase los pregunta al publicar y los guarda fuera del código.
const TEACHER_EMAILS = defineString('TEACHER_EMAILS', { description: 'Correos de las profes, separados por coma' })
// El mismo almacén que usa la página; Firebase lo da en su configuración
const BUCKET = JSON.parse(process.env.FIREBASE_CONFIG ?? '{}').storageBucket
const STUDENT_DOMAIN = 'students.english-academy.invalid' // los alumnos no dan correo: entran con usuario

function need(req, role) {
  if (!req.auth) throw new HttpsError('unauthenticated', 'sign-in')
  if (role && req.auth.token.role !== role) throw new HttpsError('permission-denied', 'role')
  return req.auth.uid
}
function text(value, field, min, max) {
  const s = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
  if (s.length < min || s.length > max) throw new HttpsError('invalid-argument', field)
  return s
}
function docId(v) {
  if (typeof v !== 'string' || !/^[\w-]{1,128}$/.test(v)) throw new HttpsError('invalid-argument', 'id')
  return v
}

function checkPassword(v) {
  if (typeof v !== 'string' || v.length < 8 || v.length > 100) throw new HttpsError('invalid-argument', 'password')
  return v
}

// ---------- Cuentas ----------
// La profe crea una cuenta normal y la convierte aquí, solo si su correo está en la lista y ya lo confirmó
export const claimTeacher = onCall(async (req) => {
  const uid = need(req)
  const { email, email_verified: verified, role } = req.auth.token
  if (role === 'teacher') return { ok: true }
  if (role) throw new HttpsError('permission-denied', 'role')
  const list = TEACHER_EMAILS.value().split(',').map((e) => e.trim().toLowerCase())
  if (!email || !list.includes(email.toLowerCase())) throw new HttpsError('permission-denied', 'teacher')
  if (!verified) throw new HttpsError('failed-precondition', 'verify')
  await auth.setCustomUserClaims(uid, { role: 'teacher' })
  return { ok: true }
})

export const registerTutor = onCall(async (req) => {
  const uid = need(req)
  const role = req.auth.token.role
  if (role && role !== 'tutor') throw new HttpsError('permission-denied', 'role')
  const name = text(req.data?.name, 'name', 2, 80)
  const digits = String(req.data?.phone ?? '').replace(/\D/g, '').replace(/^52(?=\d{10}$)/, '')
  if (!/^[1-9]\d{9}$/.test(digits)) throw new HttpsError('invalid-argument', 'phone')
  if (req.data?.consent !== true) throw new HttpsError('invalid-argument', 'consent')
  await db.doc(`tutors/${uid}`).set({
    name,
    phone: `+52${digits}`,
    email: req.auth.token.email ?? '',
    consentVersion: CONSENT_VERSION,
    consentAt: FieldValue.serverTimestamp(),
  })
  await auth.setCustomUserClaims(uid, { role: 'tutor' })
  return { ok: true }
})

export const createStudent = onCall(async (req) => {
  const tutorId = need(req, 'tutor')
  const name = text(req.data?.name, 'name', 2, 60)
  const username = String(req.data?.username ?? '').trim().toLowerCase()
  const password = checkPassword(req.data?.password)
  const schoolGrade = req.data?.grade
  if (!/^[a-z0-9][a-z0-9._-]{2,18}[a-z0-9]$/.test(username) || username.includes('..')) throw new HttpsError('invalid-argument', 'username')
  if (!GRADES.includes(schoolGrade)) throw new HttpsError('invalid-argument', 'grade')

  let user
  try {
    user = await auth.createUser({ email: `${username}@${STUDENT_DOMAIN}`, password, displayName: name })
  } catch (err) {
    if (err.code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'username')
    throw err
  }
  try {
    await auth.setCustomUserClaims(user.uid, { role: 'student' })
    await db.runTransaction(async (tx) => {
      const tutorRef = db.doc(`tutors/${tutorId}`)
      const tutor = await tx.get(tutorRef)
      const mine = await tx.get(db.collection('students').where('tutorId', '==', tutorId))
      if (!tutor.exists) throw new HttpsError('failed-precondition', 'tutor')
      if (mine.size >= MAX_STUDENTS) throw new HttpsError('resource-exhausted', 'students')
      tx.update(tutorRef, { lastStudentAt: FieldValue.serverTimestamp() }) // evita pasarse del límite con dos altas a la vez
      tx.create(db.doc(`students/${user.uid}`), {
        name,
        username,
        grade: schoolGrade,
        tutorId,
        level: null,
        placement: 'pending',
        attemptId: null,
        createdAt: FieldValue.serverTimestamp(),
      })
    })
  } catch (err) {
    await auth.deleteUser(user.uid)
    throw err
  }
  return { id: user.uid }
})

// Los alumnos no tienen correo, así que su tutor les pone otra contraseña si la olvidan
export const resetStudentPassword = onCall(async (req) => {
  const tutorId = need(req, 'tutor')
  const id = docId(req.data?.studentId)
  const password = checkPassword(req.data?.password)
  const snap = await db.doc(`students/${id}`).get()
  if (!snap.exists || snap.data().tutorId !== tutorId) throw new HttpsError('not-found', 'student')
  await auth.updateUser(id, { password })
  await auth.revokeRefreshTokens(id)
  return { ok: true }
})

// Derecho de cancelación: el tutor borra la cuenta y todos los datos del alumno
export const deleteStudent = onCall(async (req) => {
  const tutorId = need(req, 'tutor')
  const id = docId(req.data?.studentId)
  const ref = db.doc(`students/${id}`)
  const snap = await ref.get()
  if (!snap.exists || snap.data().tutorId !== tutorId) throw new HttpsError('not-found', 'student')
  await auth.deleteUser(id).catch((err) => { if (err.code !== 'auth/user-not-found') throw err })
  for (const name of ['attempts', 'results']) {
    const found = await db.collection(name).where('studentId', '==', id).get()
    await Promise.all(found.docs.map((d) => d.ref.delete()))
  }
  await ref.delete()
  return { ok: true }
})

// ---------- Examen inicial ----------
const view = (id, a) => ({
  done: false,
  attemptId: id,
  index: a.answers.length,
  total: a.items.length,
  msLeft: Math.max(0, a.deadline - Date.now()),
  question: publicQuestion(a.items[a.answers.length]),
})

function finish(tx, attemptRef, a, reason) {
  const { scores, level } = grade(a.items, a.answers)
  tx.update(attemptRef, { status: 'done', answers: a.answers, finishedAt: FieldValue.serverTimestamp() })
  tx.create(db.doc(`results/${attemptRef.id}`), {
    type: 'placement',
    studentId: a.studentId,
    tutorId: a.tutorId,
    level,
    scores,
    reason,
    answered: a.answers.filter((x) => x !== null).length,
    total: a.items.length,
    leftPage: a.leftPage,
    reopened: a.reopened,
    finishedAt: FieldValue.serverTimestamp(),
  })
  tx.update(db.doc(`students/${a.studentId}`), { level, placement: 'done' })
  return { done: true, level }
}

// Empieza el examen, o continúa el que quedó abierto (el reloj nunca se reinicia)
export const startPlacement = onCall(async (req) => {
  const uid = need(req, 'student')
  return db.runTransaction(async (tx) => {
    const ref = db.doc(`students/${uid}`)
    const student = (await tx.get(ref)).data()
    if (!student) throw new HttpsError('not-found', 'student')
    if (student.placement === 'done') return { done: true, level: student.level }
    if (student.attemptId) {
      const openRef = db.doc(`attempts/${student.attemptId}`)
      const open = (await tx.get(openRef)).data()
      if (Date.now() >= open.deadline) return finish(tx, openRef, open, 'time')
      // Recargar o cerrar la página cancela el aviso del navegador; reabrir el examen sí pasa siempre por aquí
      tx.update(openRef, { reopened: open.reopened + 1 })
      return view(openRef.id, open)
    }
    const attemptRef = db.collection('attempts').doc()
    const a = {
      studentId: uid,
      tutorId: student.tutorId,
      items: buildExam(),
      answers: [],
      leftPage: 0,
      reopened: 0,
      status: 'open',
      deadline: Date.now() + DURATION_MS,
      startedAt: FieldValue.serverTimestamp(),
    }
    tx.create(attemptRef, a)
    tx.update(ref, { placement: 'open', attemptId: attemptRef.id })
    return view(attemptRef.id, a)
  })
})

async function ownAttempt(tx, req, uid) {
  const ref = db.doc(`attempts/${docId(req.data?.attemptId)}`)
  const a = (await tx.get(ref)).data()
  if (!a || a.studentId !== uid) throw new HttpsError('not-found', 'attempt')
  return [ref, a]
}

// Guarda una respuesta y entrega la siguiente pregunta. No dice si fue correcta y no se puede regresar.
export const answerPlacement = onCall(async (req) => {
  const uid = need(req, 'student')
  const { index, choice } = req.data ?? {}
  return db.runTransaction(async (tx) => {
    const [ref, a] = await ownAttempt(tx, req, uid)
    if (a.status !== 'open') {
      const result = (await tx.get(db.doc(`results/${ref.id}`))).data()
      return { done: true, level: result.level }
    }
    if (Date.now() > a.deadline + GRACE_MS) return finish(tx, ref, a, 'time')
    if (!Number.isInteger(index) || index < 0 || index > a.answers.length) throw new HttpsError('invalid-argument', 'index')
    if (index < a.answers.length) return view(ref.id, a) // reenvío por mala conexión: cuenta la primera respuesta
    const options = a.items[index].order.length
    if (choice !== null && !(Number.isInteger(choice) && choice >= 0 && choice < options)) throw new HttpsError('invalid-argument', 'choice')
    a.answers.push(choice)
    if (a.answers.length === a.items.length) return finish(tx, ref, a, 'completed')
    tx.update(ref, { answers: a.answers })
    return view(ref.id, a)
  })
})

// El navegador avisa cuando el alumno sale de la página. Es una señal para el profe, no una prueba.
export const reportLeftPage = onCall(async (req) => {
  const uid = need(req, 'student')
  return db.runTransaction(async (tx) => {
    const [ref, a] = await ownAttempt(tx, req, uid)
    if (a.status === 'open' && a.leftPage < 99) tx.update(ref, { leftPage: a.leftPage + 1 })
    return { ok: true }
  })
})

export const allowRetake = onCall(async (req) => {
  need(req, 'teacher')
  const ref = db.doc(`students/${docId(req.data?.studentId)}`)
  return db.runTransaction(async (tx) => {
    const student = (await tx.get(ref)).data()
    if (!student) throw new HttpsError('not-found', 'student')
    if (student.placement !== 'done') throw new HttpsError('failed-precondition', 'placement')
    tx.update(ref, { placement: 'pending', level: null, attemptId: null })
    return { ok: true }
  })
})

// ---------- Videos ----------
// El archivo se sube directo a Storage (solo la profe puede); aquí se guardan sus datos y tarjetas.
export const saveVideo = onCall(async (req) => {
  need(req, 'teacher')
  const id = docId(req.data?.id)
  let parsed
  try {
    parsed = parseVideo(req.data)
  } catch (err) {
    throw new HttpsError('invalid-argument', err.message)
  }
  const [exists] = await getStorage().bucket(BUCKET).file(`videos/${id}`).exists()
  if (!exists) throw new HttpsError('failed-precondition', 'file')
  const ref = db.doc(`videos/${id}`)
  await db.runTransaction(async (tx) => {
    const old = await tx.get(ref)
    tx.set(ref, { ...parsed.video, createdAt: old.data()?.createdAt ?? FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() })
    tx.set(db.doc(`cards/${id}`), { published: parsed.video.published, level: parsed.video.level, kind: parsed.video.kind, cards: parsed.cards })
  })
  return { ok: true }
})

export const deleteVideo = onCall(async (req) => {
  need(req, 'teacher')
  const id = docId(req.data?.id)
  await getStorage().bucket(BUCKET).file(`videos/${id}`).delete({ ignoreNotFound: true })
  await Promise.all([db.doc(`videos/${id}`).delete(), db.doc(`cards/${id}`).delete()])
  return { ok: true }
})

// ---------- Clases: gramática y lectura ----------
// Lo público va a lessons/{id}; las respuestas a lessonKeys/{id}, que nadie lee desde el navegador.
async function writeLesson(id, data) {
  let parsed
  try {
    parsed = parseLesson(data)
  } catch (err) {
    throw new HttpsError('invalid-argument', err.message)
  }
  const ref = db.doc(`lessons/${id}`)
  const keyRef = db.doc(`lessonKeys/${id}`)
  const staleAudio = await db.runTransaction(async (tx) => {
    const [old, oldKey] = await Promise.all([tx.get(ref), tx.get(keyRef)])
    const prev = old.data()
    // Si cambian las preguntas o respuestas, el avance anterior de los alumnos ya no sirve
    const same = prev && JSON.stringify(prev.questions) === JSON.stringify(parsed.lesson.questions)
      && JSON.stringify(oldKey.data()?.answers) === JSON.stringify(parsed.key.answers)
    // Si cambia el texto de la lectura, el audio grabado ya no coincide: se quita
    const keepAudio = Boolean(prev?.audio) && prev.passage === parsed.lesson.passage && prev.type === parsed.lesson.type
    tx.set(ref, {
      ...parsed.lesson,
      audio: keepAudio,
      version: same ? prev.version : (prev?.version ?? 0) + 1,
      createdAt: prev?.createdAt ?? FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    })
    tx.set(keyRef, parsed.key)
    return Boolean(prev?.audio) && !keepAudio
  })
  if (staleAudio) await getStorage().bucket(BUCKET).file(`lessons/${id}`).delete({ ignoreNotFound: true })
}

export const saveLesson = onCall(async (req) => {
  need(req, 'teacher')
  await writeLesson(docId(req.data?.id), req.data)
  return { ok: true }
})

export const deleteLesson = onCall(async (req) => {
  need(req, 'teacher')
  const id = docId(req.data?.id)
  await getStorage().bucket(BUCKET).file(`lessons/${id}`).delete({ ignoreNotFound: true })
  const progress = await db.collection('progress').where('lessonId', '==', id).get()
  await Promise.all([...progress.docs.map((d) => d.ref.delete()), db.doc(`lessons/${id}`).delete(), db.doc(`lessonKeys/${id}`).delete()])
  return { ok: true }
})

// Agrega las clases iniciales que falten (con su audio). Las opciones se revuelven al importar.
export const importStarter = onCall(async (req) => {
  need(req, 'teacher')
  let added = 0
  for (const lesson of STARTER) {
    if ((await db.doc(`lessons/${lesson.id}`).get()).exists) continue
    const questions = lesson.questions.map((x) => {
      const order = shuffle(x.options.map((_, i) => i))
      return { ...x, options: order.map((i) => x.options[i]), answer: order.indexOf(x.answer) }
    })
    // Primero el audio, para que la clase nunca quede guardada a medias
    const file = fileURLToPath(new URL(`./content/audio/${lesson.id}.mp3`, import.meta.url))
    const audio = existsSync(file)
    if (audio) await getStorage().bucket(BUCKET).upload(file, { destination: `lessons/${lesson.id}`, contentType: 'audio/mpeg' })
    await writeLesson(lesson.id, { ...lesson, questions, published: true })
    if (audio) await db.doc(`lessons/${lesson.id}`).update({ audio: true })
    added++
  }
  for (const deck of STARTER_DECKS) {
    const ref = db.doc(`decks/${deck.id}`)
    if ((await ref.get()).exists) continue
    const { id, ...data } = deck
    await ref.set({ ...parseDeck({ ...data, published: true }), createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() })
    added++
  }
  return { added }
})

// El alumno manda una respuesta; el servidor dice si es correcta y guarda su avance.
// Solo para clases publicadas de su nivel, en orden, y la primera respuesta es la que cuenta.
export const checkAnswer = onCall(async (req) => {
  const uid = need(req, 'student')
  const lessonId = docId(req.data?.lessonId)
  const { index, choice } = req.data ?? {}
  return db.runTransaction(async (tx) => {
    const progressRef = db.doc(`progress/${uid}_${lessonId}`)
    const [student, lesson, key, saved] = await Promise.all([
      tx.get(db.doc(`students/${uid}`)), tx.get(db.doc(`lessons/${lessonId}`)), tx.get(db.doc(`lessonKeys/${lessonId}`)), tx.get(progressRef),
    ]).then((all) => all.map((d) => d.data()))
    if (!lesson || !key || !lesson.published || lesson.level !== student?.level) throw new HttpsError('not-found', 'lesson')
    const fresh = !saved || saved.version !== lesson.version || req.data?.restart === true
    const results = fresh ? [] : saved.results
    const reply = (i) => ({ correct: results[i], answer: key.answers[i], explain: key.explain[i] })
    if (!Number.isInteger(index) || index < 0 || index > results.length || index >= lesson.questions.length) throw new HttpsError('invalid-argument', 'index')
    if (index < results.length) return reply(index)
    if (!Number.isInteger(choice) || choice < 0 || choice >= lesson.questions[index].options.length) throw new HttpsError('invalid-argument', 'choice')
    results.push(choice === key.answers[index])
    const correct = results.filter(Boolean).length
    const done = results.length === lesson.questions.length
    const attempts = (saved?.attempts ?? 0) + (fresh ? 1 : 0)
    tx.set(progressRef, {
      studentId: uid, tutorId: student.tutorId, lessonId, level: lesson.level, title: lesson.title, type: lesson.type,
      version: lesson.version, results, correct, total: lesson.questions.length, done, attempts,
      best: done ? Math.max(saved?.best ?? 0, correct) : saved?.best ?? 0,
      updatedAt: FieldValue.serverTimestamp(),
    })
    return reply(index)
  })
})

// Solo la profe: respuestas de una clase, para editarla
export const lessonKey = onCall(async (req) => {
  need(req, 'teacher')
  const key = (await db.doc(`lessonKeys/${docId(req.data?.id)}`).get()).data()
  if (!key) throw new HttpsError('not-found', 'lesson')
  return key
})

// ---------- Juegos: listas de palabras y puntos ----------
export const saveDeck = onCall(async (req) => {
  need(req, 'teacher')
  const id = docId(req.data?.id)
  let deck
  try {
    deck = parseDeck(req.data)
  } catch (err) {
    throw new HttpsError('invalid-argument', err.message)
  }
  const ref = db.doc(`decks/${id}`)
  const old = await ref.get()
  await ref.set({ ...deck, createdAt: old.data()?.createdAt ?? FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() })
  return { ok: true }
})

export const deleteDeck = onCall(async (req) => {
  need(req, 'teacher')
  const id = docId(req.data?.id)
  const scores = await db.collection('scores').where('deckId', '==', id).get()
  await Promise.all([...scores.docs.map((d) => d.ref.delete()), db.doc(`decks/${id}`).delete()])
  return { ok: true }
})

// Guarda el mejor puntaje del alumno en un juego (solo listas publicadas de su nivel)
export const saveScore = onCall(async (req) => {
  const uid = need(req, 'student')
  const deckId = docId(req.data?.deckId)
  let game, score
  try {
    ({ game, score } = parseScore(req.data))
  } catch (err) {
    throw new HttpsError('invalid-argument', err.message)
  }
  return db.runTransaction(async (tx) => {
    const ref = db.doc(`scores/${uid}_${deckId}_${game}`)
    const [student, deck, saved] = await Promise.all([tx.get(db.doc(`students/${uid}`)), tx.get(db.doc(`decks/${deckId}`)), tx.get(ref)]).then((all) => all.map((d) => d.data()))
    if (!deck?.published || deck.level !== student?.level) throw new HttpsError('not-found', 'deck')
    const best = Math.max(saved?.best ?? 0, score)
    tx.set(ref, { studentId: uid, tutorId: student.tutorId, deckId, game, best, plays: (saved?.plays ?? 0) + 1, last: score, updatedAt: FieldValue.serverTimestamp() })
    return { best, record: score > (saved?.best ?? 0) }
  })
})

