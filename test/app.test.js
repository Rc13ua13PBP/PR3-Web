import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.js'

/** Запускає застосунок на випадковому порту і повертає базову адресу та функцію зупинки. */
async function start(options) {
  const server = createApp(options).listen(0)
  await new Promise((r) => server.once('listening', r))
  const { port } = server.address()
  return { base: `http://localhost:${port}`, close: () => new Promise((r) => server.close(r)) }
}

// Журнал запитів і стеки 500 не потрібні у виводі тестів
const quiet = () => {
  const log = console.log
  const err = console.error
  console.log = () => {}
  console.error = () => {}
  return () => {
    console.log = log
    console.error = err
  }
}

describe('Конвеєр middleware', () => {
  let srv
  let restore
  before(async () => {
    restore = quiet()
    srv = await start({ timeoutMs: 300 })
  })
  after(async () => {
    await srv.close()
    restore()
  })

  it('GET /api/books повертає 200 і масив із 4 книг', async () => {
    const res = await fetch(`${srv.base}/api/books`)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.ok(Array.isArray(body))
    assert.equal(body.length, 4)
  })

  it('GET /api/books/2 повертає потрібну книгу', async () => {
    const res = await fetch(`${srv.base}/api/books/2`)
    assert.equal(res.status, 200)
    assert.equal((await res.json()).id, 2)
  })

  it('неіснуючий id → 404 BOOK_NOT_FOUND у єдиному форматі', async () => {
    const res = await fetch(`${srv.base}/api/books/999`)
    assert.equal(res.status, 404)
    const { error } = await res.json()
    assert.equal(error.code, 'BOOK_NOT_FOUND')
    assert.ok(error.message)
    assert.ok(error.requestId)
  })

  it('id «abc» і «-5» → 400 INVALID_ID', async () => {
    for (const id of ['abc', '-5', '1.5', '0']) {
      const res = await fetch(`${srv.base}/api/books/${id}`)
      assert.equal(res.status, 400, `id=${id}`)
      assert.equal((await res.json()).error.code, 'INVALID_ID')
    }
  })

  it('невідомий маршрут → 404 ROUTE_NOT_FOUND у форматі JSON, а не HTML', async () => {
    const res = await fetch(`${srv.base}/xyz`)
    assert.equal(res.status, 404)
    assert.match(res.headers.get('content-type'), /application\/json/)
    assert.equal((await res.json()).error.code, 'ROUTE_NOT_FOUND')
  })

  it('500 не розкриває деталей помилки клієнту', async () => {
    const res = await fetch(`${srv.base}/api/boom`)
    assert.equal(res.status, 500)
    const text = await res.text()
    const { error } = JSON.parse(text)
    assert.equal(error.code, 'INTERNAL_ERROR')
    assert.equal(error.message, 'Внутрішня помилка сервера')
    assert.ok(!text.includes('secret'), 'секрет із повідомлення не має потрапити у відповідь')
    assert.ok(!text.includes('app.js'), 'стек не має потрапити у відповідь')
  })

  it('помилка в async-маршруті потрапляє в errorHandler (Express 5)', async () => {
    const res = await fetch(`${srv.base}/api/async-boom`)
    assert.equal(res.status, 500)
    assert.equal((await res.json()).error.code, 'INTERNAL_ERROR')
  })

  it('X-Request-Id: повертається переданий або генерується новий', async () => {
    const own = await fetch(`${srv.base}/api/books`, { headers: { 'X-Request-Id': 'my-id-42' } })
    assert.equal(own.headers.get('x-request-id'), 'my-id-42')
    const generated = await fetch(`${srv.base}/api/books/999`)
    const id = generated.headers.get('x-request-id')
    assert.match(id, /^[0-9a-f-]{36}$/)
    assert.equal((await generated.json()).error.requestId, id)
  })

  it('некоректний JSON → 400 INVALID_JSON', async () => {
    const res = await fetch(`${srv.base}/api/books`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"title":',
    })
    assert.equal(res.status, 400)
    assert.equal((await res.json()).error.code, 'INVALID_JSON')
  })

  it('завелике тіло → 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await fetch(`${srv.base}/api/books`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'x'.repeat(20_000) }),
    })
    assert.equal(res.status, 413)
    assert.equal((await res.json()).error.code, 'PAYLOAD_TOO_LARGE')
  })

  it('validate(schema): усі помилки повертаються одразу в details', async () => {
    const res = await fetch(`${srv.base}/api/books`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'A', year: 3000 }),
    })
    assert.equal(res.status, 400)
    const { error } = await res.json()
    assert.equal(error.code, 'VALIDATION_ERROR')
    assert.deepEqual(error.details.map((d) => d.field).sort(), ['author', 'title', 'year'])
  })

  it('коректне тіло → 201 і створена книга', async () => {
    const res = await fetch(`${srv.base}/api/books`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Енеїда', author: 'Іван Котляревський', year: 1798 }),
    })
    assert.equal(res.status, 201)
    assert.equal((await res.json()).title, 'Енеїда')
  })

  it('повільний маршрут → 503 TIMEOUT, друга відповідь не надсилається', async () => {
    const res = await fetch(`${srv.base}/api/slow`)
    assert.equal(res.status, 503)
    assert.equal((await res.json()).error.code, 'TIMEOUT')
    // чекаємо, поки маршрут «прокинеться»: він не має впасти з ERR_HTTP_HEADERS_SENT
    await new Promise((r) => setTimeout(r, 1100))
  })
})

describe('Обмежувач частоти (ліміт 3)', () => {
  let srv
  let restore
  before(async () => {
    restore = quiet()
    srv = await start({ rateLimitMax: 3 })
  })
  after(async () => {
    await srv.close()
    restore()
  })

  it('3 запити проходять, 4-й отримує 429 з Retry-After', async () => {
    const statuses = []
    let last
    for (let i = 0; i < 4; i++) {
      last = await fetch(`${srv.base}/api/books`)
      statuses.push(last.status)
      if (i < 3) await last.arrayBuffer()
    }
    assert.deepEqual(statuses, [200, 200, 200, 429])
    assert.equal(last.headers.get('x-ratelimit-limit'), '3')
    assert.equal(last.headers.get('x-ratelimit-remaining'), '0')
    assert.ok(Number(last.headers.get('retry-after')) > 0)
    assert.equal((await last.json()).error.code, 'RATE_LIMITED')
  })
})
