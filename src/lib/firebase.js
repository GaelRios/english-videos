import { initializeApp } from 'firebase/app'
import { browserSessionPersistence, connectAuthEmulator, initializeAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { connectStorageEmulator, getStorage } from 'firebase/storage'

const env = import.meta.env
const real = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID)
// Una versión publicada sin datos de Firebase no debe fingir que funciona
export const configured = real || env.DEV

const app = initializeApp(real
  ? { apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID, storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET, appId: env.VITE_FIREBASE_APP_ID }
  : { apiKey: 'demo', projectId: 'demo-english-academy', storageBucket: 'demo-english-academy.appspot.com' })

// La sesión termina al cerrar la pestaña: muchos alumnos comparten computadora
export const auth = initializeAuth(app, { persistence: browserSessionPersistence })
export const db = getFirestore(app)
export const storage = getStorage(app)
const functions = getFunctions(app, 'us-central1')

if (!real && env.DEV) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8180)
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
  connectStorageEmulator(storage, '127.0.0.1', 9199)
}

export const call = async (name, data = {}) => (await httpsCallable(functions, name)(data)).data

// Los alumnos entran con usuario; por dentro es un correo que no existe
export const loginEmail = (value) => {
  const v = value.trim().toLowerCase()
  return v.includes('@') ? v : `${v}@students.english-academy.invalid`
}

const FIELD = {
  name: 'Please write the full name.',
  phone: 'Write a 10-digit Mexican phone number.',
  consent: 'You need to accept the privacy notice to continue.',
  username: 'The username needs 4 to 20 letters or numbers, with no spaces.',
  password: 'The password needs at least 8 characters.',
  grade: 'Choose the school year.',
  title: 'Write a title of 2 to 100 letters.',
  level: 'Choose the level.',
  cards: 'Some cards have a problem with their text or time. Reload the page, open the video again and check the cards.',
  spanish: 'One card has no Spanish text. Write it or save a draft.',
  intro: 'The explanation can have up to 4,000 letters.',
  passage: 'The reading needs 50 to 4,000 letters.',
  questions: 'Write every question (up to 300 letters). A lesson has 1 to 30 questions.',
  options: 'Each question needs 2 to 4 different answers, with no empty ones.',
  answer: 'Mark the correct answer in every question.',
  explain: 'Explanations can have up to 300 letters.',
  type: 'Choose grammar or reading.',
  kind: 'Choose video or movie.',
  words: 'Write 6 to 60 words, one per line, like: apple = manzana. Don’t repeat words.',
  sentences: 'Write each sentence like: I like apples. = Me gustan las manzanas. Each one needs 3 to 14 words.',
  rights: 'Confirm that you can show this movie to your students.',
  size: 'This movie has too many subtitle cards to save. Delete some or split the movie in two.',
}
const BAD_LOGIN = 'That user or password is not correct.'
const CODE = {
  'auth/invalid-credential': BAD_LOGIN,
  'auth/user-not-found': BAD_LOGIN,
  'auth/wrong-password': BAD_LOGIN,
  'auth/invalid-email': 'Check the email or username.',
  'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
  'auth/weak-password': FIELD.password,
  'auth/password-does-not-meet-requirements': FIELD.password,
  'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'functions/already-exists': 'That username is taken. Try another one.',
  'functions/resource-exhausted': 'You have reached the limit of 6 students.',
  'functions/unauthenticated': 'Your session ended. Sign in again.',
  'storage/unauthorized': 'Your account can’t upload this file.',
  'storage/retry-limit-exceeded': 'The upload stopped. Check your internet and try again.',
  'teacher/not-listed': 'That email is not on the teacher list. Use the teacher’s email or ask for it to be added.',
  'functions/permission-denied': 'Your account can’t do that.',
}
// El servidor manda el nombre del campo malo; Firebase le agrega el código HTTP: "phone [400]"
export const errorText = (err) =>
  (err?.code === 'functions/invalid-argument' && FIELD[err.message.split(' ')[0]]) || CODE[err?.code] || 'Something went wrong. Check your connection and try again.'
