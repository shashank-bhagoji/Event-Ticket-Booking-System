# Test & Coverage Report

## Backend Test Suite (`npm run test:coverage` in `backend/`)

**Runner:** Vitest v5.1.2 (`@vitest/coverage-v8`)  
**Scope:** Unit and API endpoint tests with `backend/src/config/database.js` mocked via Vitest.

- **Test Files:** 3 passed (`tests/auth.test.js`, `tests/events.test.js`, `tests/bookings.test.js`)
- **Tests:** 58 passed (0 failed)
- **Duration:** 2.67s

### Backend Suites
- `tests/auth.test.js` — 19 passed (root status endpoint, health check, strict CORS allow/reject rules, default Vercel origin fallback, Render/Vercel origin normalization, Vercel preview subdomains, `OPTIONS` preflight headers, wildcard helper edge cases, 404/malformed JSON handling, auth middleware, registration validation, duplicate email conflict, unexpected DB `500` error handling, login & JWT signing)
- `tests/events.test.js` — 18 passed (admin role checks, event creation & duplicate `event_code` conflict on both `POST` and `PUT`, default upcoming listing & `status=upcoming|past|all` filtering, dynamic `Upcoming`/`Sold Out`/`Past Event` status & `X-Server-Time` header, search filters & `YYYY-MM-DD` expansion, read-only enforcement rejecting past-event `PUT`/`DELETE`/`add-seats` with `409`, PostgreSQL integer overflow `400`, active booking deletion safeguard)
- `tests/bookings.test.js` — 21 passed (ticket count validation unit tests, concurrent last-seat booking serialization preventing overselling, sold-out & past-event booking rejection, seat decrement transaction, preservation of past/confirmed/cancelled bookings & historical pricing on `GET /api/bookings/me`, cancellation ownership/double-cancel/start-time checks & seat restoration)

### Backend Coverage (`v8`)

| File | % Stmts | % Branch | % Funcs | % Lines | Uncovered Lines |
| --- | ---: | ---: | ---: | ---: | --- |
| **All files** | **100.00** | **92.75** | **100.00** | **100.00** | |
| `src/app.js` | 100.00 | 100.00 | 100.00 | 100.00 | |
| `src/middleware/auth.js` | 100.00 | 100.00 | 100.00 | 100.00 | |
| `src/middleware/errorHandler.js` | 100.00 | 100.00 | 100.00 | 100.00 | |
| `src/routes/authRoutes.js` | 100.00 | 100.00 | 100.00 | 100.00 | |
| `src/routes/bookingRoutes.js` | 100.00 | 50.00 | 100.00 | 100.00 | 16 |
| `src/routes/eventRoutes.js` | 100.00 | 94.44 | 100.00 | 100.00 | 65 |
| `src/services/authService.js` | 100.00 | 100.00 | 100.00 | 100.00 | |
| `src/services/bookingService.js` | 100.00 | 86.36 | 100.00 | 100.00 | 25, 70, 116 |
| `src/services/eventService.js` | 100.00 | 93.54 | 100.00 | 100.00 | 31, 100 |
| `src/utils/AppError.js` | 100.00 | 100.00 | 100.00 | 100.00 | |
| `src/utils/cors.js` | 100.00 | 92.85 | 100.00 | 100.00 | 14, 58 |
| `src/utils/eventStatus.js` | 100.00 | 87.50 | 100.00 | 100.00 | 20 |
| `src/validation/schemas.js` | 100.00 | 100.00 | 100.00 | 100.00 | |
| `src/validation/tickets.js` | 100.00 | 100.00 | 100.00 | 100.00 | |

---

## Frontend Unit Tests & Production Build (`frontend/`)

- **`npm test` (`node --test tests/eventStatus.test.js tests/apiUrl.test.js`):** 5 passed, 0 failed (`166.77ms`) covering `resolveApiBaseUrl`, `getEventStatus`, `isEventPast`, `computeServerOffsetMs`, and `getNextBoundaryDelayMs`.
- **`npm run build` (`vite build`):** Passed in `1.33s` (`2292 modules transformed`).
