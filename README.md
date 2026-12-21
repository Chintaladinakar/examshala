# EDUsphere

A multi-tenant school platform built around secure online examinations. Each institution is a *workspace*: inside it the platform runs the whole assessment loop (question bank → exam → autosaving attempt → grading → results and analytics) alongside the daily operations a school needs — attendance, timetables, assignments, study materials, leave, calendar, announcements and messaging.

Two applications share one PostgreSQL database:

| | Stack | Location |
|---|---|---|
| Frontend | Next.js 16 (App Router), React 19, Tailwind CSS 4, shadcn/ui | `frontend/` |
| Backend | Express 5, Prisma 7, PostgreSQL | `backend/` |

Both deploy together from one Vercel project (`vercel.json`): the frontend at `/`, the backend at `/_/backend`.

## Roles

| Role | Lands on | Can do |
|---|---|---|
| Student | `/studentdashboard` | Sit exams, read results and rank, timetable, attendance, announcements, messages |
| Teacher (`teacher` / `tutor`) | `/tutordashboard` | Attendance, question bank, exams, assignments and rubric grading, materials, messages |
| Principal | `/principledashboard` | Everything a teacher can do, plus people, departments, subjects, timetable, leave, approvals and institution-wide results |
| Platform admin (`org_admin`) | `/admin` | Workspaces, workspace requests, users, invitations, audit log |

A principal can switch into teaching mode from the sidebar; the capabilities change, the interface does not. Someone who belongs to several workspaces switches between them from the same place.

## Getting started

Requirements: Node.js 20 or newer, and a PostgreSQL 14+ database (Neon works well).

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env          # fill in DATABASE_URL and JWT_SECRET
npx prisma migrate deploy     # apply the 16 migrations
npm run prisma:generate
npm run dev                   # http://localhost:5000

# 2. Frontend, in a second terminal
cd frontend
npm install
cp .env.example .env.local    # fill in DATABASE_URL, JWT_SECRET, NEXT_PUBLIC_API_BASE_URL
npx prisma generate
npm run dev                   # http://localhost:3000
```

`JWT_SECRET` must be identical in both apps. The frontend verifies the backend's token before writing the session cookie, and signs a new one when a user switches workspace.

`npm run seed:admin` in `backend/` creates a platform administrator and prints a freshly generated password. It refuses to run against `NODE_ENV=production` unless `ALLOW_SEED_IN_PRODUCTION=true`.

## How the pieces talk

The browser only ever talks to the Next.js origin.

- Route handlers under `frontend/src/app/api/` either forward a request to Express, attaching the HttpOnly session cookie, or query PostgreSQL directly through Prisma (admin, principal and results screens do the latter).
- Auth endpoints are the exception: the browser calls the Express host directly for sign-in, sign-up and password reset, then hands the tokens to `/api/auth/session`, which stores them as HttpOnly cookies.
- `frontend/prisma/schema.prisma` is a mirror of `backend/prisma/schema.prisma`. The backend owns migrations; the frontend copy exists only so its direct reads are typed. Keep the model definitions identical.

Sessions use a short-lived access token plus a rotating refresh token stored server-side as a hash. Sign-up and password reset both require a 6-character one-time code, valid for 5 minutes, with 5 attempts before a 12-hour block (see `OTP_SETUP.md`).

## Design

`frontend/DESIGN.md` is the visual and interaction contract: cool monochrome, dark by default, hairline borders, colour reserved for status. `frontend/PRODUCT.md` records who the product is for and the terminology it uses. Read both before adding a screen.

Shared building blocks:

- `frontend/src/components/ui/` — shadcn/ui (Radix) primitives plus a few Cult UI additions.
- `frontend/src/components/app/` — product primitives: page header, panel, stat strip, status badge, meter, table chrome, empty and error states, confirm dialog.
- `frontend/src/components/shell/` — the application shells for each role, the navigation and the account menu.
- `frontend/src/lib/navigation.ts` — the single source of truth for every role's navigation.

## Project layout

```
examshala/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          # source of truth: 46 models
│   │   └── migrations/            # 16 migrations
│   └── src/
│       ├── server.ts              # mounts every router at /api and /api/v1
│       ├── routes/                # one file per module
│       ├── controllers/
│       ├── services/              # auth, OTP, mail, results, notifications, scheduler
│       ├── middleware/            # auth, rate limiting, validation, permissions
│       ├── lib/                   # prisma, redis, queue, jwt, storage, tenant context
│       ├── workers/               # BullMQ notification consumer
│       └── scripts/               # seed-admin, migrate-workspaces
├── frontend/
│   ├── DESIGN.md
│   ├── PRODUCT.md
│   └── src/
│       ├── app/
│       │   ├── (marketing)/       # landing page
│       │   ├── (auth)/            # sign in, sign up, password reset
│       │   ├── (onboarding)/      # workspace request, join, setup
│       │   ├── (school)/          # principal and teacher screens
│       │   ├── studentdashboard/
│       │   ├── admin/
│       │   └── api/               # route handlers
│       ├── components/
│       ├── hooks/
│       └── lib/
├── GMAIL_SETUP.md
├── OTP_SETUP.md
└── vercel.json
```

Route groups in parentheses do not appear in URLs. They exist so every screen in a group shares one layout, one shell and one server-side access check.

## Optional infrastructure

Both are optional; the app degrades cleanly without them.

- **Redis** (`REDIS_URL`) backs rate limiting shared across instances and the notification queue. Without it, rate limits are per-process and notifications are sent inline.
- **Gmail SMTP** (`GMAIL_USER`, `GMAIL_APP_PASSWORD`; see `GMAIL_SETUP.md`) delivers one-time codes and invitations. Without it, outside production the code is written to the server log and returned to the client so the flow stays usable; in production a missing or failing mail account is reported as its own error rather than a generic failure.

## Contributing

Branch from `main`, keep TypeScript strict and `npx tsc --noEmit` clean in both apps, and follow `frontend/DESIGN.md` for anything visual. API paths, payload shapes and cookie names are contracts shared by both apps: changing one means changing both sides together.

## Contact

Dinakara Chintala — [chintaladinakar7@gmail.com](mailto:chintaladinakar7@gmail.com) · [@Chintaladinakar](https://github.com/Chintaladinakar)

Licensed under the ISC License.
