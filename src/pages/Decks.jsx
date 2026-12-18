import { collection, doc } from 'firebase/firestore'
import { useState } from 'react'
import { call, db, errorText } from '../lib/firebase.js'
import { useLive } from '../lib/live.js'
import { Field, LEVELS } from '../ui.jsx'

// La profe: listas de palabras y oraciones que usan los juegos de cada nivel
export default function Decks() {
  const { data, error } = useLive(() => collection(db, 'decks'), 'all-decks')
  const [level, setLevel] = useState('A1')
  const [editing, setEditing] = useState(null)
  const [note, setNote] = useState('')

  if (editing) return <Editor deck={editing} onClose={() => setEditing(null)} />
  if (error) return <p className="error" role="alert">We couldn’t load the word lists. Reload the page.</p>
  if (!data) return <p className="loading" role="status">Loading…</p>
  const rows = data.filter((d) => d.level === level).sort((a, b) => a.title.localeCompare(b.title))
  return (
    <>
      <div className="head">
        <h1>Games</h1>
        <button className="btn" onClick={() => setEditing({ id: doc(collection(db, 'decks')).id, level, title: '', words: [], sentences: [], fresh: true })}>Add a word list</button>
      </div>
      <p className="note">Students play four games with each list: Match Up, Word Rain, Sentence Builder and Listen Up.</p>
      <div className="row">
        <Field label="Level">
          <select value={level} onChange={(e) => setLevel(e.target.value)}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
        </Field>
        <button className="link" onClick={() => call('importStarter').then(({ added }) => setNote(added ? `Added ${added} starter items.` : 'The starter lists are already here.')).catch((err) => setNote(errorText(err)))}>Add the starter lists</button>
      </div>
      {note && <p className="note" role="status">{note}</p>}
      {rows.length === 0 && <p className="note">No word lists for {level} yet.</p>}
      <div className="grid">
        {rows.map((d) => <Saved key={d.id} deck={d} onEdit={() => setEditing(d)} />)}
      </div>
    </>
  )
}

function Saved({ deck: d, onEdit }) {
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState('')
  return (
    <section className="card">
      <div className="head"><span className="tag">Word list</span><span className="tag level">{d.level}</span></div>
      <h2>{d.title}</h2>
      <p className="note">{d.words.length} words, {d.sentences.length} sentences. {d.published ? 'Students can play it.' : 'Draft, only you can see it.'}</p>
      {asking && <p>This deletes the list and the students’ scores in it. You can’t undo it.</p>}
      <div className="row">
        {asking
          ? <><button className="link danger" onClick={() => call('deleteDeck', { id: d.id }).catch((err) => setError(errorText(err)))}>Delete forever</button><button className="link" onClick={() => setAsking(false)}>Cancel</button></>
          : <><button className="link" onClick={onEdit}>Edit</button><button className="link danger" onClick={() => setAsking(true)}>Delete</button></>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}

const toText = (pairs) => pairs.map((p) => `${p.en} = ${p.es}`).join('\n')
const toPairs = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const at = l.indexOf('=')
  return at < 0 ? { en: l, es: '' } : { en: l.slice(0, at).trim(), es: l.slice(at + 1).trim() }
})

function Editor({ deck, onClose }) {
  const [title, setTitle] = useState(deck.title)
  const [level, setLevel] = useState(deck.level)
  const [words, setWords] = useState(toText(deck.words))
  const [sentences, setSentences] = useState(toText(deck.sentences))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(published) {
    const w = toPairs(words)
    const s = toPairs(sentences)
    const missing = [...w, ...s].find((p) => !p.es)
    if (missing) return setError(`“${missing.en}” has no Spanish. Write it after an equals sign: ${missing.en} = …`)
    setBusy(true)
    setError('')
    try {
      await call('saveDeck', { id: deck.id, title, level, published, words: w, sentences: s })
      onClose()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="lesson-editor">
      <button className="link" onClick={onClose}>Back to games</button>
      <h1>{deck.fresh ? 'New word list' : 'Edit word list'}</h1>
      <section className="card">
        <div className="filters">
          <Field label="Title" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />
          <Field label="Level">
            <select value={level} onChange={(e) => setLevel(e.target.value)}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
          </Field>
        </div>
        <Field label="Words (6 to 60)" hint="One per line: English = Spanish. For example: apple = manzana">
          <textarea rows={12} value={words} onChange={(e) => setWords(e.target.value)} spellCheck={false} />
        </Field>
        <Field label="Sentences for Sentence Builder (optional, 3 or more)" hint="One per line: I like apples. = Me gustan las manzanas.">
          <textarea rows={7} value={sentences} onChange={(e) => setSentences(e.target.value)} spellCheck={false} />
        </Field>
      </section>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="btn" disabled={busy} onClick={() => save(true)}>{busy ? 'Saving…' : 'Publish'}</button>
        <button className="btn second" disabled={busy} onClick={() => save(false)}>Save draft</button>
      </div>
    </div>
  )
}
