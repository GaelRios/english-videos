import { createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth'
import { useState } from 'react'
import { auth, call, errorText, loginEmail } from '../lib/firebase.js'
import { Field, Form } from '../ui.jsx'

export function SignIn({ onJoin, onTeacher }) {
  const [user, setUser] = useState('')
  const [note, setNote] = useState('')
  async function forgot() {
    if (!user.includes('@')) return setNote(user ? 'Students: ask your tutor to set a new password for you.' : 'Write your email first. Students: ask your tutor.')
    try {
      await sendPasswordResetEmail(auth, loginEmail(user))
      setNote('If that email has an account, we sent a link to change the password.')
    } catch (err) {
      setNote(errorText(err))
    }
  }
  return (
    <main className="page login">
      <section className="card">
        <h1>Sign in</h1>
        <Form button="Sign in" onSend={(d) => signInWithEmailAndPassword(auth, loginEmail(d.user), d.password)}>
          <Field label="Username or email" name="user" autoComplete="username" autoCapitalize="none" required value={user} onChange={(e) => setUser(e.target.value)} />
          <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        </Form>
        <button className="link" onClick={forgot}>I forgot my password</button>
        {note && <p className="note" role="status">{note}</p>}
        <hr />
        <p>Are you a parent or tutor?</p>
        <button className="btn second" onClick={onJoin}>Create a tutor account</button>
        <button className="link" onClick={onTeacher}>I’m the teacher</button>
      </section>
    </main>
  )
}

export function TutorSignup({ user, onBack, onTeacher }) {
  async function send(d) {
    const account = user ?? auth.currentUser ?? (await createUserWithEmailAndPassword(auth, d.email.trim(), d.password)).user
    await call('registerTutor', { name: d.name, phone: d.phone, consent: d.consent === 'on' })
    await account.getIdToken(true) // trae el permiso de tutor recién dado
  }
  return (
    <main className="page narrow">
      <section className="card">
        <h1>{user ? 'Finish your tutor account' : 'Create a tutor account'}</h1>
        <p>You create the student’s account and see their results.</p>
        <Form button="Create account" onSend={send}>
          <Field label="Full name" name="name" autoComplete="name" required minLength={2} maxLength={80} />
          <Field label="WhatsApp number" name="phone" type="tel" autoComplete="tel" required hint="10 digits. We’ll use it for results." />
          {!user && <>
            <Field label="Email" name="email" type="email" autoComplete="email" required />
            <Field label="Password" name="password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." />
          </>}
          <details className="privacy" lang="es">
            <summary>Aviso de privacidad (borrador)</summary>
            <p>Guardamos el nombre, usuario, año escolar y resultados del alumno, y el nombre, correo y teléfono del tutor. Sirven para dar las clases y avisar de los resultados. No se venden ni se usan para publicidad. El tutor puede borrar la cuenta del alumno y todos sus datos desde su panel.</p>
            <p>Este texto es un borrador y falta que lo revise un abogado.</p>
          </details>
          <label className="check" lang="es">
            <input type="checkbox" name="consent" required />
            <span>Soy madre, padre o tutor legal. Leí el aviso y autorizo el uso de los datos del alumno.</span>
          </label>
        </Form>
        <div className="row">
          <button className="link" onClick={onBack}>{user ? 'Sign out' : 'Back to sign in'}</button>
          {user && <button className="link" onClick={onTeacher}>I’m the teacher</button>}
        </div>
      </section>
    </main>
  )
}

// La profe entra con el correo que se dio de alta al publicar la plataforma y lo confirma una vez
export function TeacherJoin({ user, onBack }) {
  const [note, setNote] = useState('')
  async function claim(account) {
    try {
      await call('claimTeacher')
      await account.getIdToken(true)
    } catch (err) {
      if (err.code === 'functions/failed-precondition') {
        await sendEmailVerification(account)
        return setNote(`We sent a link to ${account.email}. Open it, then come back and press “I opened the link”.`)
      }
      if (err.code === 'functions/permission-denied') throw Object.assign(new Error(), { code: 'teacher/not-listed' })
      throw err
    }
  }
  async function start(d) {
    setNote('')
    let account = auth.currentUser
    if (!account) {
      try {
        account = (await createUserWithEmailAndPassword(auth, d.email.trim(), d.password)).user
      } catch (err) {
        if (err.code !== 'auth/email-already-in-use') throw err
        account = (await signInWithEmailAndPassword(auth, d.email.trim(), d.password)).user
      }
    }
    await claim(account)
  }
  async function opened() {
    await auth.currentUser.reload()
    await auth.currentUser.getIdToken(true)
    await claim(auth.currentUser)
  }
  return (
    <main className="page narrow">
      <section className="card">
        <h1>Teacher account</h1>
        <p>Use the email that was set up for the teacher.</p>
        {user
          ? <Form button={note ? 'I opened the link' : 'Continue'} onSend={opened}><p>Signed in as <b>{user.email}</b>.</p></Form>
          : <Form button="Continue" onSend={start}>
              <Field label="Email" name="email" type="email" autoComplete="email" required />
              <Field label="Password" name="password" type="password" autoComplete="current-password" required minLength={8} hint="New here? This creates your password. At least 8 characters." />
            </Form>}
        {note && <p className="note" role="status">{note}</p>}
        <button className="link" onClick={onBack}>{user ? 'Sign out' : 'Back to sign in'}</button>
      </section>
    </main>
  )
}
