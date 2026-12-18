import { AppError } from '../errors.js'

/**
 * Перевіряє, що :id — додатне ціле число. Підключається лише до маршрутів з параметром.
 * Перевірене значення записується в req.resourceId.
 */
export function validateId(req, res, next) {
  const raw = req.params.id
  const id = Number(raw)
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(id) || id <= 0) {
    // return обов'язковий: інакше виконання піде далі і викличе next() вдруге
    return next(AppError.badRequest('INVALID_ID', `Параметр id має бути додатним цілим числом, отримано «${raw}»`))
  }
  req.resourceId = id
  next()
}
