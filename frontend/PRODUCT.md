# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Students** at schools, colleges and coaching institutes in India. They sit timed online exams (often on a shared laptop or a phone), check results and rank, follow their timetable, read announcements, and message teachers. Usage peaks in the minutes before and during an exam, when nerves are high and the interface must get out of the way.
- **Teachers** ("tutors" in code) who mark attendance, build question banks, create exams and assignments, grade submissions with rubrics, publish results and study materials, and message students and parents. They work in short bursts between classes, mostly on a laptop.
- **Principals** (workspace owners) who run the institution: approve teachers and students, manage departments, subjects, timetables, leave, calendar and announcements, review ongoing assessments and institution-wide results, and configure the workspace. A principal can switch into "teacher mode" and use every teacher tool.
- **Platform administrators** (`org_admin`) who oversee all workspaces: approve workspace requests, invite principals, manage users, and read audit logs.
- **Parents** exist in the data model (parent-student links) but have no shipped dashboard yet.

## Product Purpose

EDUsphere is a multi-tenant school operating system centred on secure online examinations. Each institution is a *workspace*. Inside it the platform runs the full assessment loop: question bank, exam, proctored attempt, auto and rubric grading, results, analytics and leaderboards. Around that core it provides the daily operations a school needs: attendance, timetable, calendar, assignments, study materials, leave requests, announcements, and messaging. Success is an exam day that runs without incident, results that students trust, and administrators who can see the whole institution at a glance.

## Positioning

One workspace holds the whole institution, from admission requests through exam results, with role-aware views for student, teacher, principal and platform admin. The exam engine is built for autosaving, violation-tracked, time-boxed attempts rather than being a quiz plugin bolted onto an LMS.

## Operating Context

- Browser-based. Students frequently use mid-range Android phones and shared or older laptops; teachers and principals use laptops. Many classrooms have poor connectivity, so autosave and clear error states matter.
- Exam attempts are time-boxed; the attempt runner autosaves answers, tracks tab-switch violations, and auto-submits at the deadline.
- Authentication is email and password with OTP email verification (6-character alphanumeric, 5-minute expiry) for signup and password reset. Sessions use a short-lived access-token cookie and a rotating refresh token.
- Institutions onboard by requesting a workspace; a platform admin approves it; the principal then completes setup (profile, academic year, invite teachers). Teachers and students join an existing workspace by request or invite.

## Capabilities and Constraints

Confirmed functionality (backend modules and frontend routes exist for each):

- Auth: signup with OTP, signin, forgot and reset password (OTP and token flows), refresh, logout.
- Workspaces: request, approve, invite, join, switch between workspaces, suspend; principal settings.
- People: students, teachers, departments, subjects, teacher-subject mapping, classes and class membership, parent-student links, admission (join) requests.
- Academics: attendance (mark, copy, report), timetable slots, calendar events, leave requests and review, announcements, study materials with file uploads and signed downloads.
- Assessment: question bank with bulk import and approval review, exams with questions, scheduling and status, student attempts with autosave, violations and submit, exam review, results and analytics, institution summary, leaderboard, rubric-based assignment grading with plagiarism flags.
- Communication: conversations and messages between contacts, notifications with read state and preferences.
- Admin: users, workspaces, invitations, workspace requests, audit logs, platform settings.

Technical constraints:

- Frontend is Next.js 16 (App Router, React 19, Tailwind 4) in `frontend/`; backend is Express 5 and Prisma 7 on PostgreSQL (Neon) in `backend/`. Deployed together on Vercel.
- The browser talks only to the Next.js origin. Route handlers under `src/app/api/` either proxy to Express with the HttpOnly session cookie or query Postgres directly via Prisma. **All existing API routes, request and response shapes, and cookie names are fixed; the redesign changes views, not contracts.**
- Role to home: student `/studentdashboard`, teacher `/tutordashboard`, principal `/principledashboard` (plus teacher mode), org_admin `/admin`. Access rules live in `src/proxy.ts` and `src/lib/auth.ts`.
- No .env files are committed. Both services use DATABASE_URL; live verification also requires the shared JWT_SECRET and any configured Redis or SMTP values.

Terminology: *workspace* is an institution; *principal* is the workspace owner; *tutor* and *teacher* are the same role; *attempt* is one student's sitting of an exam; *join request* is an admission request.

Undecided product facts: parent dashboard scope; whether "tests" (legacy quiz pages) stay distinct from "exams".

## Brand Commitments

- Name: **EDUsphere**. Logo assets in `public/` (`logo.png`, `edusphere logo1.png`, `brandname.png`). Repository and folder are named *examshala*; the product name shown to users stays EDUsphere.
- Visual direction, pinned by the owner on 2026-11-08 for the full rebuild: **cool monochrome, dark-first**. Near-black and white, one sharp geometric sans, hairline borders, colour reserved for status. The reference register is Linear and Vercel. A light theme must exist but dark is the default.
- Component foundation, pinned by the owner: shadcn/ui (Radix) primitives, the Cult UI registry, Motion for animation, Sonner for toasts.
- Voice: plain, direct, specific. No marketing superlatives, no emoji in product UI, no joke pricing copy. The product is free for institutions while credits last; say so plainly.

## Evidence on Hand

- Real feature inventory: 13 backend route modules, 46 Prisma models, about 90 frontend pages.
- Real copy to preserve as product truth: OTP rules (OTP_SETUP.md), auth flows, role names.
- No real testimonials, customer logos, benchmark numbers, or press exist. Do not fabricate any. The landing page may demonstrate the product with clearly synthetic sample data (named as such in code comments) but may not invent customers or metrics.
- No real photography exists. Product UI renders and vector geometry are the available imagery.

## Product Principles

1. **Exam day is sacred.** Anything a student sees during an attempt must be calm, legible on a phone, and impossible to misread. Timers, autosave state and submit are first-class.
2. **One institution, one view.** The principal sees the whole school from one shell; switching to teacher mode changes capabilities, not the visual world.
3. **Familiar tools, precise details.** Operate surfaces earn trust through standard patterns (sidebar, tables, forms) executed exactly, not through novelty.
4. **Every state is designed.** Loading, empty, error, forbidden, offline and success states are written, not left to chance; empty states teach the next action.
5. **Contracts don't move.** The redesign never changes an API path, payload, cookie, or permission rule. If a feature is wrong, fix it; if it is missing, say so.

## Accessibility & Inclusion

- WCAG 2.2 AA contrast throughout; keyboard-operable navigation, dialogs and menus; visible focus rings themed from the palette.
- Phone-first for every student surface (360px wide and up). Touch targets of at least 44px during exam attempts.
- English UI; copy should survive longer translations (backend has an i18n helper).
