import assert from 'node:assert/strict'
import test from 'node:test'
import { cardAt, tidyCards, wordAt, wordsToCards } from '../../src/lib/cards.js'
import { parseVideo } from '../video.js'

// "hola," -> palabras de 0.4 s cada 0.5 s; "|" es una pausa de 2 s
const say = (text) => {
  let t = 0
  return text.split(' ').flatMap((w) => {
    if (w === '|') { t += 2; return [] }
    const word = { text: w, start: t, end: t + 0.4 }
    t += 0.5
    return [word]
  })
}
const cut = (text) => wordsToCards(say(text)).map((c) => c.en)

test('tarjetas: una oración por tarjeta, pausas y abreviaturas', () => {
  assert.deepEqual(cut('Hi there. How are you? Fine!'), ['Hi there.', 'How are you?', 'Fine!'])
  assert.deepEqual(cut('so this | is later'), ['so this', 'is later'])
  assert.deepEqual(cut('Mr. Lee woke at 7 a.m. today.'), ['Mr. Lee woke at 7 a.m. today.'])
  assert.deepEqual(wordsToCards([]), [])
  // Palabras sin tiempo o con tiempo hacia atrás: las tarjetas salen en orden y el servidor las acepta
  const messy = wordsToCards([{ text: 'Hello', start: 5, end: 5.4 }, { text: 'there.', start: 4.9, end: NaN }, { text: 'Bye', start: null, end: 9 }, { text: 'now.', start: 7, end: 7 }])
  assert.ok(messy.every((c, i) => c.end > c.start && (i === 0 || c.start >= messy[i - 1].start)))
  assert.doesNotThrow(() => parseVideo({ title: 'Test', level: 'A1', published: false, duration: 20, cards: messy }))
  const tidy = tidyCards([{ key: 'a', start: 3, end: 3, en: ' Hi  there ', es: '' }, { key: 'b', start: 2, end: 2.5, en: 'Bye', es: 'Adiós' }])
  assert.deepEqual(tidy.map((c) => [c.start, c.end, c.en]), [[3, 5, 'Hi there'], [3, 5, 'Bye']])
  assert.doesNotThrow(() => parseVideo({ title: 'Test', level: 'A1', published: false, duration: 20, cards: tidy }))
  // Sin punto, pero con pausa y mayúscula: dos tarjetas. "I" y los nombres sin pausa no cortan.
  const words = [['It', 0], ['smells', 0.4], ['great', 0.8], ['When', 1.8], ['the', 2.1], ['onion', 2.4], ['is', 2.7], ['soft', 3]]
    .map(([text, start]) => ({ text, start, end: start + 0.3 }))
  assert.deepEqual(wordsToCards(words).map((c) => c.en), ['It smells great', 'When the onion is soft'])
  assert.deepEqual(cut('so I think Laura is nice'), ['so I think Laura is nice'])
})
test('tarjetas: las largas se parten sin perder palabras ni orden', () => {
  const long = 'when I was a child we used to walk to the river every morning, and my father told us stories about the old town that nobody else remembered'
  const cards = wordsToCards(say(long))
  assert.ok(cards.length > 1 && cards.every((c) => c.en.split(' ').length <= 14))
  assert.equal(cards.map((c) => c.en).join(' '), long)
  assert.ok(cards.every((c, i) => c.end > c.start && (i === 0 || c.start >= cards[i - 1].start)))
})
test('tarjeta activa según el tiempo del video', () => {
  const cards = [{ start: 1 }, { start: 3 }, { start: 5 }]
  assert.deepEqual([0, 1, 2.9, 3, 99].map((t) => cardAt(cards, t)), [-1, 0, 0, 1, 2])
  assert.equal(cardAt([], 3), -1)
})
test('servidor: revisa los datos del video', () => {
  const ok = { title: ' Tomato  soup ', level: 'A2', published: true, duration: 60, cards: [{ start: 0, end: 1, en: 'Hi', es: 'Hola', extra: 1 }] }
  assert.deepEqual(parseVideo(ok), { video: { title: 'Tomato soup', level: 'A2', kind: 'video', published: true, duration: 60 }, cards: [{ start: 0, end: 1, en: 'Hi', es: 'Hola' }] })
  const bad = (change, field) => assert.throws(() => parseVideo({ ...ok, ...change }), { message: field })
  bad({ title: 'a' }, 'title')
  bad({ level: 'C1' }, 'level')
  bad({ published: 'yes' }, 'published')
  bad({ duration: NaN }, 'duration')
  bad({ cards: [] }, 'cards')
  bad({ cards: [{ start: 2, end: 1, en: 'x', es: 'x' }] }, 'cards')
  bad({ cards: [{ start: 5, end: 6, en: 'x', es: 'x' }, { start: 1, end: 2, en: 'x', es: 'x' }] }, 'cards')
  bad({ cards: [{ start: 0, end: 1, en: 'Hi', es: '' }] }, 'spanish')
  assert.equal(parseVideo({ ...ok, published: false, cards: [{ start: 0, end: 1, en: 'Hi', es: '' }] }).cards.length, 1)
  assert.throws(() => parseVideo(undefined))
  bad({ kind: 'song' }, 'kind')
  bad({ kind: 'movie' }, 'rights')
  assert.deepEqual(parseVideo({ ...ok, kind: 'movie', rights: true }).video, { title: 'Tomato soup', level: 'A2', kind: 'movie', rights: true, published: true, duration: 60 })
})
test('palabras: tiempos para iluminar cada palabra', () => {
  const [card] = wordsToCards(say('I like green apples.'))
  assert.deepEqual(card.w, [0, 50, 100, 150])
  assert.deepEqual([0, 0.49, 0.5, 1.2, 9].map((t) => wordAt(card, t)), [0, 1, 1, 2, 3])
  assert.equal(wordAt({ start: 0, en: 'Hi' }, 1), -1)
  const ok = { title: 'Apples', level: 'A1', published: false, duration: 9 }
  const keep = (c) => parseVideo({ ...ok, cards: [{ start: 0, end: 2, en: 'I like green apples.', es: '', ...c }] }).cards[0].w
  assert.deepEqual(keep({ w: card.w }), [0, 50, 100, 150])
  assert.equal(keep({ w: [0, 50, 100] }), undefined) // la profe cambió las palabras
  assert.equal(keep({ w: [0, 90, 50, 100] }), undefined) // fuera de orden
  assert.equal(keep({ w: [0, 50, 100, 9999] }), undefined) // fuera de la tarjeta
})
test('películas largas: si no caben los tiempos de palabras, se guardan sin ellos', () => {
  const card = (i, es) => ({ start: i * 3, end: i * 3 + 2, en: 'This is a fairly long sentence for the movie test, ok?', es, w: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100] })
  const movie = (es) => ({ title: 'Movie', level: 'B1', kind: 'movie', rights: true, published: true, duration: 9000, cards: Array.from({ length: 3000 }, (_, i) => card(i, es)) })
  const parsed = parseVideo(movie('Esta es una oración larga para la prueba, de verdad.'.repeat(3) + ' Sí, claro.'))
  assert.equal(parsed.cards.length, 3000)
  assert.ok(parsed.cards.every((c) => !c.w))
  assert.throws(() => parseVideo(movie('x'.repeat(300))), { message: 'size' })
})
