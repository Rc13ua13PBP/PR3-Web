import express from 'express'
import { books, findBook } from './data.js'
import { AppError } from './errors.js'
import { requestLogger } from './middleware/requestLogger.js'
import { createRateLimit } from './middleware/rateLimit.js'
import { createTimeout } from './middleware/timeout.js'
import { validateId } from './middleware/validateId.js'
import { validate } from './middleware/validate.js'
import { notFound } from './middleware/notFound.js'
import { errorHandler } from './middleware/errorHandler.js'

const bookSchema = {
  title: { type: 'string', required: true, minLength: 2, maxLength: 200 },
  author: { type: 'string', required: true, minLength: 2, maxLength: 100 },
  year: { type: 'integer', required: true, min: 1450, max: new Date().getFullYear() },
}

/**
 * Фабрика застосунку: параметри дозволяють тестам задати малий ліміт або короткий таймаут.
 * Порядок реєстрації = порядок, у якому запит проходить ланцюг.
 */
export function createApp({ rateLimitMax = 20, rateLimitWindowMs = 60_000, timeoutMs = 5000 } = {}) {
  const app = express()
  app.set('trust proxy', false) // за реверс-проксі змінити на кількість проксі (див. звіт)

  // 1. Журнал — першим, щоб бачити всі запити, зокрема відхилені
  app.use(requestLogger)
  // 2. Обмежувач — до розбору тіла
  app.use(createRateLimit({ max: rateLimitMax, windowMs: rateLimitWindowMs }))
  // 3. Таймаут відповіді
  app.use(createTimeout(timeoutMs))
  // 4. Розбір JSON (ліміт 10 КБ → 413 для завеликого тіла)
  app.use(express.json({ limit: '10kb' }))

  // 5. Маршрути
  app.get('/api/books', (req, res) => {
    res.json(books)
  })

  app.get('/api/books/:id', validateId, (req, res, next) => {
    const book = findBook(req.resourceId)
    if (!book) return next(AppError.notFound(`Книгу з id ${req.resourceId} не знайдено`, 'BOOK_NOT_FOUND'))
    res.json(book)
  })

  // Заглушка створення: перевіряє тіло і повертає «створену» книгу, нічого не зберігаючи
  app.post('/api/books', validate(bookSchema), (req, res) => {
    const { title, author, year } = req.body
    res.status(201).json({ id: books.length + 1, title: title.trim(), author: author.trim(), year })
  })

  // Тестові маршрути для перевірки обробника помилок
  app.get('/api/boom', () => {
    throw new Error('Синхронний збій: секретний рядок підключення postgres://admin:secret@db')
  })

  app.get('/api/async-boom', async () => {
    await new Promise((r) => setTimeout(r, 10))
    throw new Error('Асинхронний збій після await')
  })

  // Повільний маршрут для перевірки таймауту
  app.get('/api/slow', async (req, res) => {
    await new Promise((r) => setTimeout(r, timeoutMs + 1000))
    if (res.headersSent) return // таймаут уже відповів 503 — друга відповідь заборонена
    res.json({ ok: true })
  })

  // 6. Невідомі маршрути → 404, 7. централізований обробник помилок — в самому кінці
  app.use(notFound)
  app.use(errorHandler)

  return app
}
