# EventPass — Event Ticket Booking System

A full-stack Event Ticket Booking System built with **Node.js / Express**, **PostgreSQL**, **React**, **Vite**, and **Tailwind CSS**. Users can register, sign in, search and filter upcoming events, book tickets with transactional seat tracking, and cancel eligible bookings. Admins can create, update, soft-delete events, and add seats.

## Tech Stack

- **Backend:** Node.js, Express 5, PostgreSQL (`pg`), JWT (`jsonwebtoken`), `bcryptjs`, `zod`, `helmet`, `cors`, `express-rate-limit`
- **Frontend:** React 19, React Router, Vite 8, Tailwind CSS v4, Axios, Lucide Icons
- **Testing & CI:** Vitest, Supertest, `@vitest/coverage-v8`, GitHub Actions (`.github/workflows/ci.yml`)

## Project Structure

```text
event-ticket-booking-system/
├── backend/
│   ├── database/schema.sql
│   ├── src/
│   │   ├── config/database.js
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── validation/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── tests/
│   ├── vite.config.js
│   └── package.json
├── .github/workflows/ci.yml
├── prompts/
├── reports/
├── screenshots/
├── .gitignore
└── README.md
```

## Features & Business Rules

- **Authentication & Authorization:** JWT authentication (`HS256`) with `USER` and `ADMIN` roles; registration always creates `USER` accounts.
- **Past-Event Lifecycle Management:**
  - Events compute status dynamically against PostgreSQL `TIMESTAMPTZ` / `NOW()` server time and `seats_available`: `Upcoming`, `Sold Out`, or `Past Event`.
  - Both User and Admin dashboards provide three responsive tabs (`Upcoming Events` default, `Past Events`, `All Events`) working alongside all search filters.
  - Past events are never auto-deleted from PostgreSQL; they are rendered in read-only mode on both dashboards (`Booking Closed` on User cards) and strictly protected by backend `409 Conflict` guards against `PUT`, `DELETE`, and `/add-seats`.
  - Frontend uses `X-Server-Time` clock offset synchronization (`useServerClock`) to refresh UI state automatically when an event crosses its scheduled start time.
- **Event Management (Admin):** Create upcoming events, edit/add seats/soft-delete upcoming events (deletion blocked if active confirmed bookings exist). Event codes are unique and stored uppercase.
- **Search & Discovery:** Filter non-deleted events across `status=upcoming|past|all` by `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, and `maxPrice`.
- **Transactional Booking & Cancellation:**
  - Ticket counts must be whole numbers `>= 1` and `<= seats_available`.
  - Past/started events cannot be booked or cancelled.
  - Bookings record historical `unit_price`, `total_price`, timestamp, and `status` (`confirmed` / `cancelled`) inside a row-locked (`FOR UPDATE`) transaction and are preserved in `My Bookings` even after events finish.
  - Only the booking owner can cancel a `confirmed` booking before start time, which restores `seats_available`.

## Architectural Decisions

- **Server-Side Time Authority (`TIMESTAMPTZ` + `X-Server-Time`):** All lifecycle filtering (`event_date > NOW()` / `<= NOW()`) and mutation locks run against PostgreSQL UTC `TIMESTAMPTZ` and `NOW()`. `GET /api/events`, `GET /api/events/search`, and `GET /api/bookings/me` expose `X-Server-Time` (allowed in CORS `exposedHeaders`) so the React SPA stays synchronized regardless of user timezone or local clock skew.
- **Backend Read-Only Enforcement:** Admin UI disables editing, adding seats, and deleting past events, and `eventService.js` enforces the same rules inside `FOR UPDATE` transactions (`409 Conflict`) so direct API calls cannot mutate historical events.
- **Preservation of Historical Records:** Past events are never purged; `getMyBookings` preserves all `confirmed`, `cancelled`, and past bookings with their booked `unit_price` and `total_price`.
- **Modular UI & Helpers:** Status computation is shared cleanly in `backend/src/utils/eventStatus.js` and `frontend/src/utils/eventStatus.js`, alongside reusable `EventStatusTabs` and `StatusBadge` React components.

## API Endpoints

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a new user account |
| `POST` | `/api/auth/login` | Public | Log in and receive JWT token |
| `GET` | `/api/health` | Public | Database connectivity health check |
| `GET` | `/api/events` | Authenticated | List events (`?status=upcoming\|past\|all`, defaults to `upcoming`) |
| `GET` | `/api/events/search` | Authenticated | Filter events (`status`, `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`) |
| `POST` | `/api/events` | Admin | Create a new event |
| `PUT` | `/api/events/:id` | Admin | Update upcoming event details (`409` on past events) |
| `DELETE` | `/api/events/:id` | Admin | Soft-delete upcoming event without active bookings (`409` on past/booked events) |
| `POST` | `/api/events/:id/add-seats` | Admin | Add seats to an upcoming event (`409` on past events) |
| `POST` | `/api/events/:id/book` | Authenticated | Book tickets for an upcoming event with available seats |
| `GET` | `/api/bookings/me` | Authenticated | View logged-in user's booking history with `event_status` & `can_cancel` |
| `POST` | `/api/bookings/:id/cancel` | Authenticated | Cancel user's own confirmed booking before start time |

## Local Setup & Running

### 1. Install Dependencies

```powershell
cd backend
npm install

cd ../frontend
npm install
```

### 2. Configure Environment Variables

Create `backend/.env` from `backend/.env.example`:

```env
PORT=5000
NODE_ENV=development
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DB_NAME?sslmode=verify-full
JWT_SECRET=replace-with-a-strong-random-secret
FRONTEND_URL=http://localhost:5173
```

Create `frontend/.env` from `frontend/.env.example`:

```env
VITE_API_URL=http://localhost:5000/api
```

### 3. Initialize Database Schema

Once dependencies are installed and `DATABASE_URL` is configured in `backend/.env`, initialize the PostgreSQL tables (the backend also runs `ensureSchema()` automatically on startup):

```powershell
# Using the built-in Node initializer (no psql required)
cd backend
npm run db:init

# Or using psql
psql "$env:DATABASE_URL" -f backend/database/schema.sql
```

*(To test admin features, promote a registered user in PostgreSQL: `UPDATE users SET role = 'ADMIN' WHERE email = 'your-email@example.com';`.)*

### 4. Run Backend & Frontend

Terminal 1 — Backend (`http://localhost:5000`):

```powershell
cd backend
npm run dev
```

Terminal 2 — Frontend (`http://localhost:5173`):

```powershell
cd frontend
npm run dev
```

### 5. Run Tests & Production Build

```powershell
# Backend tests + coverage (58 tests across 3 files, 100% statements/lines/functions, 92.75% branches)
cd backend
npm run test:coverage

# Frontend unit tests (5 tests) & production build
cd ../frontend
npm test
npm run build
```

See [reports/test-report.md](reports/test-report.md) for the full test and coverage report.

## Deployment

### Backend (Render / Railway / Heroku / Fly.io)
- **Live Backend URL:** `https://event-ticket-booking-system-7pcz.onrender.com` (Health check: `https://event-ticket-booking-system-7pcz.onrender.com/api/health`)
- **Root Directory:** `backend`
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Environment Variables:**
  - `NODE_ENV=production`
  - `DATABASE_URL` (PostgreSQL connection string, e.g. Neon with `?sslmode=verify-full`)
  - `JWT_SECRET` (strong random secret; startup blocks the placeholder value in production)
  - `FRONTEND_URL` (`https://event-ticket-booking-system-tawny.vercel.app` — normalized automatically, supports comma-separated origins and automatically permits your project's `https://event-ticket-booking-system-tawny-*.vercel.app` preview URLs)

### Frontend (Vercel / Netlify / Cloudflare Pages)
- **Live Frontend URL:** `https://event-ticket-booking-system-tawny.vercel.app`
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:** `VITE_API_URL=https://event-ticket-booking-system-7pcz.onrender.com/api` *(if `/api` is omitted, the frontend automatically appends `/api`; production builds also default to this Render URL when unset)*
- **SPA Routing:** `frontend/vercel.json` and `frontend/public/_redirects` are included so client-side routes (`/login`, `/bookings`, `/admin`) work on page refresh.

## Screenshots

### Login & Authentication
![Login Page](screenshots/login.png)

### User Dashboard (Search, Filters & Lifecycle Tabs)
![User Dashboard](screenshots/dashboard.png)

### Event Cards & Ticket Booking
![Event Booking Cards](screenshots/booking-flow.png)

### Admin Dashboard (Create & Manage Events)
![Admin Dashboard Create Event](screenshots/admin-dashboard-1.png)

![Admin Dashboard Event List](screenshots/admin-dashboard-2.png)

## My AI Usage

### AI Tools Used
- **ChatGPT:** Used to bootstrap the initial repository setup and brainstorm the assessment architecture, review prompts, and checklist.
- **Antigravity (Gemini):** Used to debug Vite/React configuration issues, harden backend/frontend deployment settings, implement past-event lifecycle management with Red-Green-Refactor TDD, expand test coverage, and prepare documentation.

### How AI Was Used
- **Project Setup & Debugging:** Diagnosed broken Vite template configuration, moved `AuthContext.jsx` to `src/context/`, updated `index.html`, installed missing React/Tailwind/Router packages, fixed Neon `sslmode=verify-full` configuration, and fixed `datetime-local` date-range filtering.
- **Past-Event Lifecycle & Hardening:** Implemented `status=upcoming|past|all` filtering, dynamic `Upcoming`/`Sold Out`/`Past Event` calculation, `X-Server-Time` frontend synchronization, backend read-only enforcement (`409` on past-event mutations), and Render/Vercel deployment configs.
- **Testing & Documentation:** Followed Red-Green-Refactor TDD across `backend/tests/` (`58` tests including concurrent last-seat booking protection and Render/Vercel CORS checks) and `frontend/tests/` (`5` tests), generated `reports/test-report.md`, and documented architecture in `README.md`.

### Reflection on AI Impact
Using AI tools accelerated diagnosing configuration mismatches, identifying concurrency/timezone/CORS edge cases, and writing comprehensive TDD tests while keeping all PostgreSQL `FOR UPDATE` transactional integrity, authorization checks, and business rules verified against the kata specification. Exported session logs and summaries are stored in `prompts/` (`ai-session.jsonl`, `additional-prompts.txt`, `chatgpt-conversation.txt`, `README.md`), and both ChatGPT and Antigravity are credited via `Co-authored-by:` commit trailers.
