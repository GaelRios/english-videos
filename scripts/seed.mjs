// Crea cuentas de PRUEBA en el simulador: una profe, un tutor y un alumno. Uso: npm run seed
// Solo funciona con el simulador; estas contraseñas nunca se usan en el proyecto real.
import { createRequire } from 'node:module'

process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8180'
const require = createRequire(new URL('../functions/package.json', import.meta.url))
const { initializeApp } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { FieldValue, getFirestore } = require('firebase-admin/firestore')
initializeApp({ projectId: 'demo-english-academy' })
const auth = getAuth()
const db = getFirestore()

const ACCOUNTS = [
  { uid: 'demo-teacher', email: 'teacher@example.com', password: 'demo-teacher', role: 'teacher' },
  { uid: 'demo-tutor', email: 'tutor@example.com', password: 'demo-tutor', role: 'tutor' },
  { uid: 'demo-student', email: 'sofia@students.english-academy.invalid', password: 'demo-student', role: 'student' },
]
for (const { uid, email, password, role } of ACCOUNTS) {
  await auth.deleteUser(uid).catch(() => {})
  await auth.createUser({ uid, email, password })
  await auth.setCustomUserClaims(uid, { role })
}
await db.doc('tutors/demo-tutor').set({ name: 'Tutor de prueba', phone: '+528100000000', email: 'tutor@example.com', consentVersion: 'demo', consentAt: FieldValue.serverTimestamp() })
await db.doc('students/demo-student').set({
  name: 'Sofía Prueba', username: 'sofia', grade: '2-secundaria', tutorId: 'demo-tutor',
  level: null, placement: 'pending', attemptId: null, createdAt: FieldValue.serverTimestamp(),
})
console.log('Listo. Usuario y contraseña:')
console.log('  Profe:  teacher@example.com / demo-teacher')
console.log('  Tutor:  tutor@example.com / demo-tutor')
console.log('  Alumno: sofia / demo-student')
