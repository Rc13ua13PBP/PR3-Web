import { AppError } from '../errors.js'

/**
 * Підвищена складність («добре»): перевірка req.body за простою схемою.
 * Повертає ВСІ помилки одразу в details, а не лише першу.
 *
 * Схема: { поле: { type: 'string' | 'integer', required?, minLength?, maxLength?, min?, max? } }
 */
export function validate(schema) {
  return function validateBody(req, res, next) {
    const body = req.body
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      return next(AppError.badRequest('VALIDATION_ERROR', 'Тіло запиту має бути JSON-об’єктом', [
        { field: '(body)', message: 'очікується об’єкт' },
      ]))
    }

    const details = []
    for (const [field, rule] of Object.entries(schema)) {
      const value = body[field]
      if (value === undefined || value === null || value === '') {
        if (rule.required) details.push({ field, message: 'обов’язкове поле' })
        continue
      }
      if (rule.type === 'string') {
        if (typeof value !== 'string') {
          details.push({ field, message: 'має бути рядком' })
          continue
        }
        const len = value.trim().length
        if (rule.minLength && len < rule.minLength) details.push({ field, message: `мінімум ${rule.minLength} символи` })
        if (rule.maxLength && len > rule.maxLength) details.push({ field, message: `максимум ${rule.maxLength} символів` })
      }
      if (rule.type === 'integer') {
        if (!Number.isInteger(value)) {
          details.push({ field, message: 'має бути цілим числом' })
          continue
        }
        if (rule.min !== undefined && value < rule.min) details.push({ field, message: `не менше ${rule.min}` })
        if (rule.max !== undefined && value > rule.max) details.push({ field, message: `не більше ${rule.max}` })
      }
    }

    if (details.length) {
      return next(AppError.badRequest('VALIDATION_ERROR', 'Дані не пройшли перевірку', details))
    }
    next()
  }
}
