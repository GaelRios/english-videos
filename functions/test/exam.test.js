import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test from 'node:test'
import { BANK } from '../placement/bank.js'
import { assignLevel, buildExam, grade, publicQuestion } from '../placement/exam.js'

const s = (a1, a2, b1) => ({ A1: { hits: a1, total: 6 }, A2: { hits: a2, total: 9 }, B1: { hits: b1, total: 9 } })

test('banco: ids únicos, 4 opciones distintas y audio grabado', () => {
  assert.equal(new Set(BANK.map((x) => x.id)).size, BANK.length)
  for (const x of BANK) {
    assert.equal(new Set(x.options).size, 4, x.id)
    assert.equal(Boolean(x.script), x.skill === 'listening', x.id)
    const { audio } = publicQuestion({ id: x.id, order: [0, 1, 2, 3] })
    if (x.script) assert.ok(existsSync(new URL(`../../public${audio}`, import.meta.url)), x.id)
  }
})

test('asigna nivel en los límites', () => {
  assert.equal(assignLevel(s(0, 0, 0)), 'A1')
  assert.equal(assignLevel(s(6, 5, 0)), 'A1')
  assert.equal(assignLevel(s(6, 6, 5)), 'A2')
  assert.equal(assignLevel(s(6, 6, 6)), 'B1')
  assert.equal(assignLevel(s(6, 5, 9)), 'A1') // lo difícil sin la base no cuenta
})

test('examen: 24 preguntas sin repetir, de fácil a difícil', () => {
  for (let i = 0; i < 200; i++) {
    const items = buildExam()
    assert.equal(new Set(items.map((x) => x.id)).size, 24)
    assert.deepEqual(items.map((x) => x.id.slice(0, 2)), [...Array(6).fill('a1'), ...Array(9).fill('a2'), ...Array(9).fill('b1')])
  }
})

test('califica según el orden revuelto', () => {
  const items = buildExam()
  assert.equal(grade(items, items.map((x) => x.order.indexOf(0))).level, 'B1')
  const bad = grade(items, items.map((x) => x.order.indexOf(1)))
  assert.equal(bad.level, 'A1')
  assert.equal(bad.scores.A1.hits, 0)
  assert.equal(grade(items, []).scores.B1.total, 9)
})

test('la pregunta pública no filtra respuesta, nivel, id ni texto del audio', () => {
  for (const x of BANK) {
    const p = publicQuestion({ id: x.id, order: [3, 2, 1, 0] })
    assert.deepEqual(Object.keys(p).sort(), ['audio', 'options', 'passage', 'prompt', 'skill'])
    if (x.script) assert.ok(!JSON.stringify(p).includes(x.script))
    assert.ok(!JSON.stringify(p).includes(x.id))
  }
})
