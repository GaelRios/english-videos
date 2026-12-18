// Revisa una clase (gramática o lectura) antes de guardarla y separa lo público de las respuestas.
export const LESSON_TYPES = ['grammar', 'reading']
const LEVELS = ['A1', 'A2', 'B1']

const clean = (v, max) => (typeof v === 'string' ? v.trim().replace(/[ \t]+/g, ' ') : '').slice(0, max + 1)

// Devuelve { lesson, key }; lanza un Error con el nombre del campo malo
export function parseLesson(data) {
  const fail = (field) => { throw new Error(field) }
  if (!LESSON_TYPES.includes(data?.type)) fail('type')
  if (!LEVELS.includes(data.level)) fail('level')
  const title = clean(data.title, 100)
  if (title.length < 2 || title.length > 100) fail('title')
  if (typeof data.published !== 'boolean') fail('published')
  const reading = data.type === 'reading'
  const body = clean(reading ? data.passage : data.intro, 4000)
  if (body.length > 4000 || (reading && body.length < 50)) fail(reading ? 'passage' : 'intro')
  if (!Array.isArray(data.questions) || data.questions.length === 0 || data.questions.length > 30) fail('questions')

  const answers = []
  const explain = []
  const questions = data.questions.map((x) => {
    const prompt = clean(x?.prompt, 300)
    const options = Array.isArray(x?.options) ? x.options.map((o) => clean(o, 150)) : []
    if (!prompt || prompt.length > 300) fail('questions')
    if (options.length < 2 || options.length > 4 || options.some((o) => !o || o.length > 150)) fail('options')
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) fail('options')
    if (!Number.isInteger(x.answer) || x.answer < 0 || x.answer >= options.length) fail('answer')
    const why = clean(x.explain, 300)
    if (why.length > 300) fail('explain')
    answers.push(x.answer)
    explain.push(why)
    return { prompt, options }
  })
  return {
    lesson: { type: data.type, level: data.level, title, published: data.published, [reading ? 'passage' : 'intro']: body, questions },
    key: { answers, explain },
  }
}
