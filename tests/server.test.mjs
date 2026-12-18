// Prueba el servidor y las reglas contra el simulador (debe estar corriendo: npm run emulators).
// Usa HTTP directo, como lo haría alguien que se salta la página.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { before, describe, test } from 'node:test'
import { byId } from '../functions/placement/bank.js'

const PROJECT = 'demo-english-academy'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8180'
const require = createRequire(new URL('../functions/package.json', import.meta.url))
const { initializeApp } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { getFirestore } = require('firebase-admin/firestore')
initializeApp({ projectId: PROJECT })
const auth = getAuth()
const db = getFirestore()

const run = Date.now().toString(36)
const PASSWORD = `test-${run}-pass`
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts'
const post = async (url, body, token) => {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) })
  return { status: r.status, body: await r.json() }
}
const signIn = async (email) => (await post(`${AUTH}:signInWithPassword?key=demo`, { email, password: PASSWORD, returnSecureToken: true })).body
const call = async (name, data, token) => {
  const { body } = await post(`http://127.0.0.1:5001/${PROJECT}/us-central1/${name}`, { data }, token)
  return body.error ? { error: body.error.status } : body.result
}
const DOCS = `http://127.0.0.1:8180/v1/projects/${PROJECT}/databases/(default)/documents`
const read = async (path, token) => (await fetch(`${DOCS}/${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} })).status

async function newTutor(tag) {
  const email = `${tag}-${run}@example.com`
  const first = (await post(`${AUTH}:signUp?key=demo`, { email, password: PASSWORD, returnSecureToken: true })).body
  assert.deepEqual(await call('registerTutor', { name: 'Tutor Prueba', phone: '+52 81 1234 5678', consent: true }, first.idToken), { ok: true })
  return { id: first.localId, token: (await signIn(email)).idToken }
}
async function leveled(tutor, tag, level) {
  const s = await newStudent(tutor, tag)
  await db.doc(`students/${s.id}`).update({ level, placement: 'done' })
  return s
}
async function newStudent(tutor, tag) {
  const username = `${tag}${run}`
  const r = await call('createStudent', { name: 'Alumno Prueba', grade: '1-secundaria', username, password: PASSWORD }, tutor.token)
  assert.ok(r.id, JSON.stringify(r))
  return { id: r.id, username, token: (await signIn(`${username}@students.english-academy.invalid`)).idToken }
}
// Contesta el examen mirando el intento privado con permisos de administrador (solo la prueba puede)
async function takeExam(student, isRight) {
  let v = await call('startPlacement', {}, student.token)
  const { items } = (await db.doc(`attempts/${v.attemptId}`).get()).data()
  while (!v.done) {
    const { id, order } = items[v.index]
    v = await call('answerPlacement', { attemptId: v.attemptId, index: v.index, choice: order.indexOf(isRight(byId.get(id).level) ? 0 : 1) }, student.token)
    assert.ok(!v.error, JSON.stringify(v))
  }
  return v
}

let tutorA, tutorB, ana, beto, teacher
before(async () => {
  ;[tutorA, tutorB] = await Promise.all([newTutor('a'), newTutor('b')])
  ;[ana, beto] = await Promise.all([newStudent(tutorA, 'ana'), newStudent(tutorB, 'beto')])
  const u = await auth.createUser({ email: `t-${run}@example.com`, password: PASSWORD })
  await auth.setCustomUserClaims(u.uid, { role: 'teacher' })
  teacher = { token: (await signIn(`t-${run}@example.com`)).idToken }
})

// Va sola y primero: si otra prueba consulta alumnos a la vez, el simulador contesta 409 (ocupado) en vez de 403
test('reglas: cada quien ve lo suyo y nadie escribe', async () => {
  const tutorC = await newTutor('c')
  const own = await newStudent(tutorC, 'ivan')
  assert.equal(await read(`students/${own.id}`, own.token), 200)
  assert.equal(await read(`students/${own.id}`, tutorC.token), 200)
  assert.equal(await read(`students/${own.id}`, teacher.token), 200)
  for (const token of [undefined, beto.token, tutorB.token]) assert.equal(await read(`students/${own.id}`, token), 403)
  assert.equal(await read(`tutors/${tutorC.id}`, own.token), 403)
  assert.equal(await read('students', tutorC.token), 403) // lista completa
  assert.equal(await read('students', teacher.token), 200)
  for (const token of [own.token, tutorC.token, teacher.token]) {
    const r = await fetch(`${DOCS}/students/${own.id}?updateMask.fieldPaths=level`, {
      method: 'PATCH', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ fields: { level: { stringValue: 'B1' } } }),
    })
    assert.equal(r.status, 403)
  }
  assert.equal((await db.doc(`students/${own.id}`).get()).data().level, null)
})

// Cada prueba usa sus propios alumnos, así que corren a la vez
describe('servidor', { concurrency: true }, () => {
test('cuentas: sin permiso o con datos malos no entra', async () => {
  const raw = (await post(`${AUTH}:signUp?key=demo`, { email: `x-${run}@example.com`, password: PASSWORD, returnSecureToken: true })).body.idToken
  const good = { name: 'Xi', phone: '8112345678', consent: true }
  assert.equal((await call('registerTutor', good)).error, 'UNAUTHENTICATED')
  assert.equal((await call('registerTutor', { ...good, consent: 'true' }, raw)).error, 'INVALID_ARGUMENT')
  assert.equal((await call('registerTutor', { ...good, phone: '123' }, raw)).error, 'INVALID_ARGUMENT')
  const kid = { name: 'Xi', grade: '1-prepa', username: `xi${run}`, password: PASSWORD }
  for (const token of [raw, ana.token, teacher.token]) assert.equal((await call('createStudent', kid, token)).error, 'PERMISSION_DENIED')
  assert.equal((await call('registerTutor', good, ana.token)).error, 'PERMISSION_DENIED')
  assert.equal((await call('createStudent', { ...kid, username: ana.username }, tutorA.token)).error, 'ALREADY_EXISTS')
  assert.equal((await call('createStudent', { ...kid, password: 'corta' }, tutorA.token)).error, 'INVALID_ARGUMENT')
  assert.equal((await call('createStudent', { ...kid, username: 'a b' }, tutorA.token)).error, 'INVALID_ARGUMENT')
})

test('examen: no se puede repetir, saltar, cambiar ni espiar', async () => {
  const s = await newStudent(tutorA, 'cami')
  const v = await call('startPlacement', {}, s.token)
  assert.equal(v.total, 24)
  for (const token of [s.token, tutorA.token, teacher.token]) assert.equal(await read(`attempts/${v.attemptId}`, token), 403)
  assert.deepEqual((await call('startPlacement', {}, s.token)).question, v.question) // recargar no da otras preguntas
  const send = (index, choice, who = s) => call('answerPlacement', { attemptId: v.attemptId, index, choice }, who.token)
  assert.equal((await send(0, 0, beto)).error, 'NOT_FOUND')
  assert.equal((await send(5, 0)).error, 'INVALID_ARGUMENT')
  assert.equal((await send(0, 9)).error, 'INVALID_ARGUMENT')
  // Dos envíos a la vez de la misma pregunta: solo cuenta uno
  const both = await Promise.all([send(0, 1), send(0, 2)])
  assert.deepEqual(both.map((x) => x.index), [1, 1])
  await send(0, 3)
  const saved = (await db.doc(`attempts/${v.attemptId}`).get()).data().answers
  assert.equal(saved.length, 1)
  assert.notEqual(saved[0], 3)
  // Salir de la página queda registrado, y otro alumno no puede ensuciar el registro
  const leave = (who) => call('reportLeftPage', { attemptId: v.attemptId }, who.token)
  assert.deepEqual(await leave(s), { ok: true })
  assert.deepEqual(await leave(s), { ok: true })
  assert.equal((await leave(beto)).error, 'NOT_FOUND')
  // Se acaba el tiempo: se califica lo que haya
  await db.doc(`attempts/${v.attemptId}`).update({ deadline: Date.now() - 60_000 })
  assert.deepEqual(await send(1, 0), { done: true, level: 'A1' })
  assert.deepEqual(await call('startPlacement', {}, s.token), { done: true, level: 'A1' })
  const result = (await db.doc(`results/${v.attemptId}`).get()).data()
  assert.equal(result.reason, 'time')
  assert.equal(result.leftPage, 2)
  assert.equal(result.reopened, 1)
})

test('asigna A1, A2 y B1, y solo el profe permite repetir', async () => {
  const kids = await Promise.all(['uno', 'dos', 'tres'].map((t) => newStudent(tutorB, t)))
  const got = await Promise.all([
    takeExam(kids[0], (l) => l === 'A1'), takeExam(kids[1], (l) => l !== 'B1'), takeExam(kids[2], () => true),
  ])
  assert.deepEqual(got.map((x) => x.level), ['A1', 'A2', 'B1'])
  const { attemptId } = (await db.doc(`students/${kids[2].id}`).get()).data()
  assert.equal(await read(`results/${attemptId}`, tutorB.token), 200)
  assert.equal(await read(`results/${attemptId}`, kids[2].token), 200)
  assert.equal(await read(`results/${attemptId}`, tutorA.token), 403)
  const again = { studentId: kids[2].id }
  for (const token of [kids[2].token, tutorB.token]) assert.equal((await call('allowRetake', again, token)).error, 'PERMISSION_DENIED')
  assert.deepEqual(await call('allowRetake', again, teacher.token), { ok: true })
  const v = await call('startPlacement', {}, kids[2].token)
  assert.notEqual(v.attemptId, attemptId)
})

test('borrar alumno elimina todos sus datos, y solo su tutor puede', async () => {
  const s = await newStudent(tutorA, 'dani')
  await takeExam(s, () => true)
  assert.equal((await call('deleteStudent', { studentId: s.id }, tutorB.token)).error, 'NOT_FOUND')
  assert.deepEqual(await call('deleteStudent', { studentId: s.id }, tutorA.token), { ok: true })
  for (const c of ['attempts', 'results']) assert.equal((await db.collection(c).where('studentId', '==', s.id).get()).size, 0)
  assert.equal((await db.doc(`students/${s.id}`).get()).exists, false)
  await assert.rejects(auth.getUser(s.id))
})

test('contraseña olvidada: solo su tutor la cambia', async () => {
  const s = await newStudent(tutorA, 'eli')
  const change = (token, password) => call('resetStudentPassword', { studentId: s.id, password }, token)
  assert.equal((await change(tutorB.token, 'otra-clave-1')).error, 'NOT_FOUND')
  assert.equal((await change(s.token, 'otra-clave-1')).error, 'PERMISSION_DENIED')
  assert.equal((await change(tutorA.token, 'corta')).error, 'INVALID_ARGUMENT')
  assert.deepEqual(await change(tutorA.token, 'otra-clave-1'), { ok: true })
  assert.equal((await signIn(`${s.username}@students.english-academy.invalid`)).idToken, undefined)
})

test('videos: solo la profe sube, y los alumnos solo ven los publicados', async () => {
  const id = `v${run}`
  const bucket = `${PROJECT}.appspot.com`
  const FILES = `http://127.0.0.1:9199/v0/b/${bucket}/o`
  const upload = async (token, type = 'video/mp4') => (await fetch(`${FILES}?name=videos/${id}`, {
    method: 'POST', headers: { 'content-type': type, 'x-goog-upload-protocol': 'raw', ...(token && { authorization: `Firebase ${token}` }) }, body: 'video de prueba',
  })).status
  const download = async (token) => (await fetch(`${FILES}/videos%2F${id}?alt=media`, { headers: token ? { authorization: `Firebase ${token}` } : {} })).status
  const family = await newTutor('v')
  const [lia, bruno] = await Promise.all([leveled(family, 'lia', 'A1'), leveled(family, 'bruno', 'A2')])
  const video = { id, title: 'Sopa', level: 'A1', published: false, duration: 60, cards: [{ start: 0, end: 2, en: 'Hi.', es: 'Hola.' }] }
  const save = (change, token = teacher.token) => call('saveVideo', { ...video, ...change }, token)

  for (const token of [undefined, ana.token, tutorA.token]) assert.equal(await upload(token), 403)
  assert.equal(await upload(teacher.token, 'text/html'), 403)
  assert.equal((await save({})).error, 'FAILED_PRECONDITION') // sin archivo no hay video
  assert.equal(await upload(teacher.token), 200)
  for (const token of [ana.token, tutorA.token]) assert.equal((await save({}, token)).error, 'PERMISSION_DENIED')
  assert.equal((await save({ cards: [] })).error, 'INVALID_ARGUMENT')

  assert.deepEqual(await save({}), { ok: true })
  for (const c of ['videos', 'cards']) {
    assert.equal(await read(`${c}/${id}`, teacher.token), 200)
    assert.equal(await read(`${c}/${id}`, lia.token), 403) // borrador
  }
  assert.deepEqual(await save({ published: true }), { ok: true })
  for (const c of ['videos', 'cards']) {
    assert.equal(await read(`${c}/${id}`, lia.token), 200)
    for (const token of [undefined, bruno.token, ana.token, tutorA.token]) assert.equal(await read(`${c}/${id}`, token), 403) // otro nivel, sin nivel o tutor
  }
  assert.equal(await download(lia.token), 200)
  for (const token of [undefined, bruno.token, ana.token]) assert.equal(await download(token), 403)

  assert.equal((await call('deleteVideo', { id }, ana.token)).error, 'PERMISSION_DENIED')
  assert.deepEqual(await call('deleteVideo', { id }, teacher.token), { ok: true })
  assert.equal(await download(teacher.token), 404)
  assert.equal((await db.doc(`cards/${id}`).get()).exists, false)
})

test('profe: solo con correo de la lista y confirmado', async () => {
  const email = 'claim@example.com'
  await auth.getUserByEmail(email).then((u) => auth.deleteUser(u.uid)).catch(() => {})
  const fresh = async (address) => {
    const u = (await post(`${AUTH}:signUp?key=demo`, { email: address, password: PASSWORD, returnSecureToken: true })).body
    return { id: u.localId, token: u.idToken }
  }
  const outsider = await fresh(`nope-${run}@example.com`)
  await auth.updateUser(outsider.id, { emailVerified: true })
  assert.equal((await call('claimTeacher', {}, (await signIn(`nope-${run}@example.com`)).idToken)).error, 'PERMISSION_DENIED')
  assert.equal((await call('claimTeacher', {}, tutorA.token)).error, 'PERMISSION_DENIED') // un tutor no se vuelve profe
  const me = await fresh(email)
  assert.equal((await call('claimTeacher', {}, me.token)).error, 'FAILED_PRECONDITION') // falta confirmar el correo
  await auth.updateUser(me.id, { emailVerified: true })
  assert.deepEqual(await call('claimTeacher', {}, (await signIn(email)).idToken), { ok: true })
  assert.equal((await auth.getUser(me.id)).customClaims.role, 'teacher')
  await auth.deleteUser(me.id)
})

test('clases: la profe las controla y el alumno solo practica las de su nivel', async () => {
  const id = `l${run}`
  const family = await newTutor('l')
  const [lia, bruno] = await Promise.all([leveled(family, 'lia2', 'A1'), leveled(family, 'bruno2', 'A2')])
  const lesson = {
    id, type: 'grammar', level: 'A1', title: 'Verbo to be', intro: 'Use is with one person.', published: true,
    questions: [
      { prompt: 'She ___ happy.', options: ['are', 'is'], answer: 1, explain: 'One person: is.' },
      { prompt: 'They ___ here.', options: ['are', 'is'], answer: 0, explain: 'They: are.' },
    ],
  }
  for (const token of [lia.token, tutorA.token]) assert.equal((await call('saveLesson', lesson, token)).error, 'PERMISSION_DENIED')
  assert.equal((await call('saveLesson', { ...lesson, questions: [{ prompt: 'x', options: ['a', 'a'], answer: 0 }] }, teacher.token)).error, 'INVALID_ARGUMENT')
  assert.deepEqual(await call('saveLesson', lesson, teacher.token), { ok: true })

  // Las respuestas nunca se leen desde el navegador, y otros niveles no ven la clase
  for (const token of [lia.token, teacher.token]) assert.equal(await read(`lessonKeys/${id}`, token), 403)
  assert.equal(await read(`lessons/${id}`, lia.token), 200)
  for (const token of [bruno.token, ana.token, tutorA.token, undefined]) assert.equal(await read(`lessons/${id}`, token), 403)
  assert.ok(!JSON.stringify((await db.doc(`lessons/${id}`).get()).data()).includes('"answer'))

  const check = (who, index, choice, extra = {}) => call('checkAnswer', { lessonId: id, index, choice, ...extra }, who.token)
  assert.equal((await check(bruno, 0, 1)).error, 'NOT_FOUND')
  assert.equal((await check(lia, 1, 0)).error, 'INVALID_ARGUMENT') // en orden
  assert.deepEqual(await check(lia, 0, 0), { correct: false, answer: 1, explain: 'One person: is.' })
  assert.equal((await check(lia, 0, 1)).correct, false) // la primera respuesta es la que cuenta
  assert.equal((await check(lia, 1, 0)).correct, true)
  const p = `progress/${lia.id}_${id}`
  assert.equal(await read(p, lia.token), 200)
  assert.equal(await read(p, family.token), 200)
  assert.equal(await read(p, tutorB.token), 403)
  let saved = (await db.doc(p).get()).data()
  assert.deepEqual([saved.correct, saved.total, saved.done, saved.best], [1, 2, true, 1])
  await check(lia, 0, 1, { restart: true })
  await check(lia, 1, 0)
  saved = (await db.doc(p).get()).data()
  assert.deepEqual([saved.correct, saved.attempts, saved.best], [2, 2, 2])

  // Borrador: el alumno ya no lo ve ni puede contestar
  assert.deepEqual(await call('saveLesson', { ...lesson, published: false }, teacher.token), { ok: true })
  assert.equal(await read(`lessons/${id}`, lia.token), 403)
  assert.equal((await check(lia, 0, 1, { restart: true })).error, 'NOT_FOUND')
  assert.deepEqual(await call('deleteLesson', { id }, teacher.token), { ok: true })
  for (const path of [`lessons/${id}`, `lessonKeys/${id}`, p]) assert.equal((await db.doc(path).get()).exists, false)
})

test('clases iniciales: se importan con audio y solo de su nivel', async () => {
  const b1 = await leveled(await newTutor('s'), 'caro', 'B1')
  assert.equal((await call('importStarter', {}, b1.token)).error, 'PERMISSION_DENIED')
  const first = await call('importStarter', {}, teacher.token)
  assert.ok(first.added >= 0, JSON.stringify(first))
  assert.deepEqual(await call('importStarter', {}, teacher.token), { added: 0 })
  const audio = async (lessonId, token) => (await fetch(`http://127.0.0.1:9199/v0/b/${PROJECT}.appspot.com/o/lessons%2F${lessonId}?alt=media`, { headers: { authorization: `Firebase ${token}` } })).status
  assert.equal(await read('lessons/starter-b1-reading', b1.token), 200)
  assert.equal(await audio('starter-b1-reading', b1.token), 200)
  assert.equal(await audio('starter-a1-reading', b1.token), 403)
  const { questions } = (await db.doc('lessons/starter-a1-grammar').get()).data()
  const { answers } = (await db.doc('lessonKeys/starter-a1-grammar').get()).data()
  assert.equal(questions[0].options[answers[0]], 'is') // las opciones se revolvieron sin perder la respuesta
})

test('juegos: listas por nivel y mejores puntajes', async () => {
  const id = `d${run}`
  const family = await newTutor('g')
  const [lia, bruno] = await Promise.all([leveled(family, 'lia3', 'A1'), leveled(family, 'bruno3', 'A2')])
  const words = ['apple', 'pear', 'grape', 'lemon', 'mango', 'melon'].map((en) => ({ en, es: `${en}-es` }))
  const deck = { id, title: 'Fruit', level: 'A1', published: true, words, sentences: [] }
  for (const token of [lia.token, family.token]) assert.equal((await call('saveDeck', deck, token)).error, 'PERMISSION_DENIED')
  assert.equal((await call('saveDeck', { ...deck, words: words.slice(0, 3) }, teacher.token)).error, 'INVALID_ARGUMENT')
  assert.deepEqual(await call('saveDeck', deck, teacher.token), { ok: true })
  assert.equal(await read(`decks/${id}`, lia.token), 200)
  for (const token of [bruno.token, family.token, undefined]) assert.equal(await read(`decks/${id}`, token), 403)

  const score = (who, game, points) => call('saveScore', { deckId: id, game, score: points }, who.token)
  assert.equal((await score(bruno, 'rain', 100)).error, 'NOT_FOUND')
  assert.equal((await score(lia, 'rain', 999999)).error, 'INVALID_ARGUMENT')
  assert.deepEqual(await score(lia, 'rain', 300), { best: 300, record: true })
  assert.deepEqual(await score(lia, 'rain', 120), { best: 300, record: false })
  const path = `scores/${lia.id}_${id}_rain`
  assert.deepEqual(((s) => [s.best, s.plays, s.last])((await db.doc(path).get()).data()), [300, 2, 120])
  assert.equal(await read(path, family.token), 200)
  assert.equal(await read(path, bruno.token), 403)
  assert.deepEqual(await call('deleteDeck', { id }, teacher.token), { ok: true })
  for (const p of [`decks/${id}`, path]) assert.equal((await db.doc(p).get()).exists, false)
})
})
