import assert from 'node:assert/strict'
import test from 'node:test'
import { STARTER } from '../content/starter.js'
import { parseLesson } from '../lessons.js'

const base = {
  type: 'reading', level: 'B1', title: 'A text', published: true, passage: 'x'.repeat(60),
  questions: [{ prompt: 'Why?', options: ['A', 'B', 'C'], answer: 2, explain: 'Because.' }],
}

test('clase: separa lo público de las respuestas', () => {
  const { lesson, key } = parseLesson(base)
  assert.deepEqual(key, { answers: [2], explain: ['Because.'] })
  assert.ok(!JSON.stringify(lesson).includes('answer'))
  assert.deepEqual(lesson.questions, [{ prompt: 'Why?', options: ['A', 'B', 'C'] }])
})

test('clase: rechaza datos malos', () => {
  const bad = (change, field) => assert.throws(() => parseLesson({ ...base, ...change }), { message: field })
  bad({ type: 'game' }, 'type')
  bad({ level: 'C2' }, 'level')
  bad({ title: '' }, 'title')
  bad({ passage: 'short' }, 'passage')
  bad({ questions: [] }, 'questions')
  bad({ questions: [{ prompt: 'Q', options: ['A'], answer: 0 }] }, 'options')
  bad({ questions: [{ prompt: 'Q', options: ['A', 'a'], answer: 0 }] }, 'options')
  bad({ questions: [{ prompt: 'Q', options: ['A', 'B'], answer: 2 }] }, 'answer')
  bad({ published: 1 }, 'published')
})

test('clases iniciales: todas son válidas, una por tipo y nivel', () => {
  for (const l of STARTER) parseLesson({ ...l, published: true })
  assert.deepEqual(STARTER.map((l) => `${l.level}-${l.type}`).sort(), ['A1-grammar', 'A1-reading', 'A2-grammar', 'A2-reading', 'B1-grammar', 'B1-reading'])
  assert.equal(new Set(STARTER.map((l) => l.id)).size, STARTER.length)
})

test('juegos: listas de palabras y puntos', async () => {
  const { parseDeck, parseScore } = await import('../decks.js')
  const { STARTER_DECKS } = await import('../content/decks.js')
  for (const d of STARTER_DECKS) {
    const parsed = parseDeck({ ...d, published: true })
    assert.equal(parsed.words.length, 12)
    assert.equal(parsed.sentences.length, 6)
  }
  assert.deepEqual(STARTER_DECKS.map((d) => d.level).sort(), ['A1', 'A1', 'A2', 'A2', 'B1', 'B1'])
  const ok = { title: 'Fruit', level: 'A1', published: true, words: ['apple', 'pear', 'grape', 'lemon', 'mango', 'melon'].map((en) => ({ en, es: en })) }
  assert.deepEqual(parseDeck(ok).sentences, [])
  const bad = (change, field) => assert.throws(() => parseDeck({ ...ok, ...change }), { message: field })
  bad({ words: ok.words.slice(0, 5) }, 'words')
  bad({ words: [...ok.words, { en: 'Apple', es: 'x' }] }, 'words')
  bad({ sentences: [{ en: 'Hi', es: 'Hola' }] }, 'sentences')
  bad({ level: 'C1' }, 'level')
  assert.deepEqual(parseScore({ game: 'rain', score: 120 }), { game: 'rain', score: 120 })
  assert.throws(() => parseScore({ game: 'rain', score: 99999 }), { message: 'score' })
  assert.throws(() => parseScore({ game: 'poker', score: 1 }), { message: 'game' })
})
