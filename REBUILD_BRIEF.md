# EDUsphere UI rebuild: brief for page-rebuild agents

Project: `C:\Users\dino\Downloads\PROJECTS\examshala` (Next.js 16 App Router frontend in `frontend/`, Express 5 + Prisma backend in `backend/`).
The owner asked for a full rebuild of every screen: new layout and content, rich but minimalist, and every feature working exactly as it should. The visual direction is pinned: cool monochrome, dark-first, Linear/Vercel register. The foundation is already built. You rebuild the screens in your scope on top of it.

## Read first (mandatory)

1. `frontend/DESIGN.md` — the visual and interaction contract. Follow it exactly.
2. `frontend/PRODUCT.md` — users, roles, terminology, principles.
3. Reference screens already rebuilt to the standard:
   - `frontend/src/app/(school)/students/page.tsx` — table page: header, toolbar, filters, table states, row menu, add dialog with tabs, confirm dialog, credential reveal, optimistic update with rollback.
   - `frontend/src/app/(auth)/signup/page.tsx` — multi-step form with server errors.
4. Primitives: `frontend/src/components/app/*`, shells in `frontend/src/components/shell/*` (`useSchool()` in `school-shell.tsx`), shadcn components in `frontend/src/components/ui/*`, helpers `frontend/src/lib/api.ts` (`api`, `fetchJson`), `frontend/src/hooks/use-resource.ts`, `frontend/src/lib/format.ts`.

## What "done" means for each screen in your scope

- It renders inside the existing layout shell. Remove page-level frames: `DashboardSidebar`, `TeacherSidebar`, `TeacherHeader`, student `Header`/`Sidebar`, `min-h-screen flex` wrappers, `max-w-* mx-auto p-6` containers. A page starts with `<PageHeader />`.
- Every feature the current file has still works: same API URL, method, payload fields and response handling. Read the current file completely before rewriting. For each call, open the Next route handler under `frontend/src/app/api/...` and, when it proxies, the backend route and controller under `backend/src/...` to confirm the real request and response shapes. Fix the UI wherever it disagrees with the real shape.
- Broken behaviour is fixed: wrong field names, swallowed errors, dead buttons, `alert()`/`confirm()`, `window.location.reload()` used to refresh data, fake/mock/hardcoded data shown to users (invented percentages, "top 10% of your class", fake workspaces, sample results, placeholder handlers like `alert('Navigating to…')`). If a feature cannot work because the API doesn't support it, remove the dead control and list it in your report. Never fake data.
- All five states are designed: loading skeleton shaped like the content, empty state that teaches the next action, error with retry, success, and forbidden/unavailable where a role lacks access.
- Works at 360 px wide with no horizontal page scroll (tables scroll inside `TableFrame`), and in both dark and light themes.

## Hard rules

- Colours only through semantic tokens (`bg-card`, `text-muted-foreground`, `border`, `text-success|warning|destructive|info`, `StatusBadge`, `Meter`). No raw palette classes, no hex, no gradients, no glow, no emoji, no uppercase tracked micro-labels, no eyebrow text above headings, no `font-black`/`font-extrabold`, no nested cards, no big-number hero tiles, no progress rings or donuts. Use `Meter` for shares and progress.
- Use `toast` from `sonner` for action feedback and `getUserFriendlyErrorMessage(err, { action })` for error text. Use `ConfirmDialog` before destructive actions.
- Charts: shadcn `ChartContainer` from `components/ui/chart.tsx` with recharts, series colours `var(--chart-1)`…`var(--chart-5)`, no gradients.
- (school) pages gate by role with `useSchool()` (`isPrincipal`, `principalMode`, `teachingMode`). Do not use `useUser()` for gating.
- Copy: sentence case, plain, specific, calm. Buttons name their action. Errors name the problem and the way forward.
- Installed packages (do not install anything): radix-ui (via shadcn), lucide-react, motion, sonner, recharts, date-fns, react-day-picker, cmdk, vaul, zod, zustand, input-otp, clsx/cn.

## Ownership

- Edit only the files listed in your scope. Create new components only inside the folder named in your scope.
- You may edit Next.js route handlers under `frontend/src/app/api/` that only your screens call, to fix real bugs (missing auth or ownership checks, wrong queries, mock fallbacks). Keep the URL and the `{ success, data }` / `{ success: false, error: { code, message } }` envelope. Use `requireSchoolAuth`, `requirePrincipal`, `requireTeacherOrPrincipal` from `src/lib/school/authz.ts` and `jsonOk`, `jsonError`, `mapAuthzError` from `src/lib/school/http.ts`.
- Do not edit: `src/components/ui/*`, `src/components/app/*`, `src/components/shell/*`, `src/lib/api.ts`, `src/lib/navigation.ts`, `src/lib/format.ts`, `src/hooks/*`, `src/app/globals.css`, `src/app/layout.tsx`, any `layout.tsx` outside your scope, `PRODUCT.md`, `DESIGN.md`, `package.json`, anything under `backend/`, or files another agent owns. Do not delete old shared components (`DashboardSidebar`, `NotificationBell`, `teacher/*`, `ResultsView`, etc.); just stop importing them. The lead deletes orphans at the end.
- If a shared primitive, a layout, or a backend endpoint needs a change, describe it precisely in your report (file, line, change). The lead applies it.

## Verification before you finish

Run from `C:\Users\dino\Downloads\PROJECTS\examshala\frontend`:

1. Typecheck (other agents are editing other files at the same time, so filter to yours):
   `DBPOST_uri=postgresql://p:p@localhost:5432/p npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "<pattern matching your paths>"` → no output.
2. Lint: `npx eslint <your files>` → no errors.
3. Banned-pattern grep over your files, fix every hit:
   `grep -nE "slate-|gray-[0-9]|teal-|indigo-|emerald-|rose-|violet-|amber-|sky-|cyan-|purple-|bg-white|text-white|#[0-9a-fA-F]{6}|alert\(|confirm\(|location\.reload|font-black|font-extrabold|uppercase tracking|DashboardSidebar|TeacherSidebar|TeacherHeader" <your files>`
4. Runtime look (recommended): local servers already run at http://localhost:3100 (frontend) and http://localhost:5100 (backend) against a scratch database. Accounts: `principal@demo.local`, `teacher@demo.local`, `student@demo.local`, `admin@demo.local`, password `Demo1234`. Screenshot helper:
   `cd C:/Users/dino/AppData/Local/Temp/claude/648ee88866c081b6/8559a0b7-250e-4a65-961a-d1015fcfda7d/scratchpad/shots && MSYS_NO_PATHCONV=1 node shoot.mjs ../review/<your-letter> <principal|teacher|student|admin|anon> /route [/route ...]`
   Env: `WIDTH=390` for phone, `THEME=light`, `FULL=1` for full page. Open the PNGs with the Read tool and fix what you see. Never start, stop or restart a server, and never write to any database directly. Never use the URLs in `backend/.env` or `frontend/.env` (those are the owner's real systems). Demo data is being seeded in parallel, so some screens may be sparse; still check empty states.
5. Git: do not commit, stash, reset or checkout. Other agents share the working tree.

## Your final message (report)

Concise, as lists:
- Files rewritten, created, deleted.
- Bugs found and fixed, one line each.
- Problems outside your scope (shared/backend/layout), each with file:line and the exact change needed.
- Controls removed because the API cannot support them.
- Verification: tsc, eslint, grep results, and which screenshots you checked.
