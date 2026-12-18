import { AppError } from '../errors.js'

/**
 * Підвищена складність («відмінно»): якщо маршрут не відповів за `ms`, клієнт отримує 503.
 * Таймаут НЕ зупиняє сам обробник — JavaScript не вміє перервати чужу функцію ззовні.
 * Обробник продовжує роботу, тому перед відповіддю він має перевіряти res.headersSent.
 */
export function createTimeout(ms = 5000) {
  return function timeout(req, res, next) {
    const timer = setTimeout(() => {
      if (!res.headersSent) next(AppError.timeout(ms))
    }, ms)
    const clear = () => clearTimeout(timer)
    res.on('finish', clear)
    res.on('close', clear)
    next()
  }
}
