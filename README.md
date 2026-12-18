# Практична робота 3. Власне проміжне ПЗ та обробник помилок

Бровинський Максим, 23ПР2 · Web-програмування

Невеликий REST-сервер на Express 5 (JavaScript, ES-модулі). Запит проходить ланцюг middleware:
журнал → обмежувач частоти → таймаут → розбір JSON → маршрути → 404 → централізований обробник помилок.

## Запуск

```bash
npm install
npm start        # http://localhost:3000
npm run dev      # з автоперезапуском (node --watch)
npm test         # 14 тестів (node --test)
```

Потрібен Node.js 20 або новіший.

## Маршрути

| Метод | Шлях | Відповідь |
|---|---|---|
| GET | `/api/books` | 200, масив із 4 книг |
| GET | `/api/books/:id` | 200 книга · 400 `INVALID_ID` · 404 `BOOK_NOT_FOUND` |
| POST | `/api/books` | 201 (заглушка) · 400 `VALIDATION_ERROR` / `INVALID_JSON` · 413 `PAYLOAD_TOO_LARGE` |
| GET | `/api/boom` | 500 `INTERNAL_ERROR` (синхронна помилка) |
| GET | `/api/async-boom` | 500 `INTERNAL_ERROR` (помилка після `await`) |
| GET | `/api/slow` | 503 `TIMEOUT` через 5 с |
| будь-який | невідомий | 404 `ROUTE_NOT_FOUND` |

Формат помилки:

```json
{ "error": { "code": "INVALID_ID", "message": "…", "requestId": "…", "details": "за потреби" } }
```

Обмежувач: 20 запитів на хвилину з однієї адреси, заголовки `X-RateLimit-Limit`,
`X-RateLimit-Remaining`, `Retry-After`, відповідь 429 `RATE_LIMITED`.

## Структура

```
src/
├── server.js               запуск сервера
├── app.js                  createApp({ rateLimitMax, rateLimitWindowMs, timeoutMs })
├── errors.js               клас AppError і фабрики 400 / 404 / 429 / 503
├── data.js                 4 книги в пам'яті
└── middleware/
    ├── requestLogger.js    час, requestId, метод, URL, статус, тривалість
    ├── rateLimit.js        фіксоване вікно без бібліотек
    ├── timeout.js          503 через 5 с, захист через res.headersSent
    ├── validateId.js       додатне ціле → req.resourceId
    ├── validate.js         validate(schema) для req.body, усі помилки в details
    ├── notFound.js         404 для невідомих маршрутів
    └── errorHandler.js     централізований обробник (4 параметри)
test/
└── app.test.js             14 тестів
```
