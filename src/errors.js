/**
 * Операційна помилка застосунку з HTTP-статусом і машинним кодом.
 * Такі помилки очікувані (неправильний id, ліміт запитів) — їхній текст можна показати клієнту.
 */
export class AppError extends Error {
  /**
   * @param {number} status  HTTP-статус (400, 404, 429…)
   * @param {string} code    машинний код для клієнта, напр. 'INVALID_ID'
   * @param {string} message зрозуміле повідомлення
   * @param {unknown} [details] додаткові відомості (список помилок валідації тощо)
   */
  constructor(status, code, message, details) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
    if (details !== undefined) this.details = details
  }

  static badRequest(code = 'BAD_REQUEST', message = 'Некоректний запит', details) {
    return new AppError(400, code, message, details)
  }

  static notFound(message = 'Ресурс не знайдено', code = 'NOT_FOUND') {
    return new AppError(404, code, message)
  }

  static tooManyRequests(retryAfterSec) {
    return new AppError(429, 'RATE_LIMITED', 'Забагато запитів. Спробуйте пізніше', {
      retryAfter: retryAfterSec,
    })
  }

  static timeout(ms) {
    return new AppError(503, 'TIMEOUT', `Сервер не встиг відповісти за ${ms / 1000} с`)
  }
}
