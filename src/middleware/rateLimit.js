import { AppError } from '../errors.js'

/**
 * Обмежувач частоти «фіксоване вікно» без зовнішніх бібліотек.
 * На кожну адресу (req.ip) — не більше `max` запитів за вікно `windowMs`.
 * Стоїть після логера (щоб 429 теж потрапляли в журнал) і до express.json()
 * (щоб не витрачати ресурси на розбір тіла запиту, який буде відхилено).
 */
export function createRateLimit({ max = 20, windowMs = 60_000 } = {}) {
  const hits = new Map() // ip -> { count, windowStart }

  // Періодично прибираємо застарілі записи, щоб Map не росла безмежно
  const cleanup = setInterval(() => {
    const now = Date.now()
    for (const [ip, entry] of hits) {
      if (now - entry.windowStart >= windowMs) hits.delete(ip)
    }
  }, windowMs)
  cleanup.unref() // не тримаємо процес живим через таймер

  return function rateLimit(req, res, next) {
    const now = Date.now()
    const key = req.ip
    let entry = hits.get(key)
    if (!entry || now - entry.windowStart >= windowMs) {
      entry = { count: 0, windowStart: now }
      hits.set(key, entry)
    }
    entry.count += 1

    const remaining = Math.max(0, max - entry.count)
    res.setHeader('X-RateLimit-Limit', String(max))
    res.setHeader('X-RateLimit-Remaining', String(remaining))

    if (entry.count > max) {
      const retryAfterSec = Math.ceil((entry.windowStart + windowMs - now) / 1000)
      return next(AppError.tooManyRequests(retryAfterSec))
    }
    next()
  }
}
