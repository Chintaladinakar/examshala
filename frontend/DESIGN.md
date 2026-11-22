# EDUsphere design system

Cool monochrome, dark-first. Near-black and white, one geometric sans, hairline borders, colour reserved for status. The register is Linear and Vercel: familiar product patterns executed precisely. Light theme exists and must look as considered as dark.

Product truth lives in `PRODUCT.md`. This file is the visual and interaction contract.

## Foundations

### Colour

Use the semantic Tailwind tokens only. They are defined in `src/app/globals.css` for both themes.

| Token class | Use |
|---|---|
| `bg-background` | Page ground |
| `bg-card` | Panels, tables, popovers' parent surfaces |
| `bg-muted`, `bg-accent` | Hover, selected rows, quiet fills |
| `text-foreground` | Primary text, active icons |
| `text-muted-foreground` | Secondary text, labels, meta |
| `border` (default border colour) | Every hairline |
| `text-success` `text-warning` `text-destructive` `text-info` | Status only: present/absent, passed/failed, pending, errors |
| `bg-primary` / `text-primary-foreground` | The one primary button per view |

Never use raw palette classes (`slate-*`, `gray-*`, `teal-*`, `indigo-*`, `emerald-*`, `rose-*`, `violet-*`, `amber-*`, `blue-*`, `red-*`, `green-*`) or hex values in components. Status colour appears through `StatusBadge`, `Meter` tones, or the `text-*` status tokens, never as decoration.

### Type

Geist Sans for everything; Geist Mono only for codes, IDs, passwords and countdown clocks.

| Role | Classes |
|---|---|
| Page title (one `h1` per screen) | `text-2xl font-semibold tracking-[-0.025em]` (via `PageHeader`) |
| Section / panel title | `text-sm font-medium` |
| Body | `text-sm` |
| Meta, captions, table secondary | `text-xs text-muted-foreground` |
| Figures | `text-2xl font-semibold tracking-[-0.03em] tabular` |

Sentence case everywhere. No uppercase tracked micro-labels, no eyebrow text above headings, no `font-black` or `font-extrabold`. Numbers in tables and figures use the `tabular` utility.

### Space and shape

- Shell supplies page padding. Inside a page: `space-y-6` between blocks, `gap-4`/`gap-6` in grids.
- Panels: `rounded-xl border bg-card`, padding `p-4 md:p-5`. Controls: `rounded-lg`. Pills only for badges.
- One elevation per surface: a border, not a border plus shadow. Shadows only on floating layers (menus, dialogs, toasts) and they come from the shadcn components.
- Never nest a bordered surface inside another. Inside a `Panel`, use `divide-y` lists or `PanelSection`.

### Signature: the rule

`Meter` (`components/app/meter.tsx`) is a thin line that fills to show a share: time left in an exam, attendance, a score, completion. It is the product's one recurring visual idea. Monochrome by default; give it a tone only when the value carries a status (`toneByValue={{ danger: 60, warning: 75 }}` for attendance). Use it instead of progress rings, donut charts and big percentage tiles.

### Motion

- 150–250 ms, ease-out (`ease-[var(--ease-out-expo)]`). Motion conveys a state change: open, close, select, save, reorder.
- No page-load choreography, no staggered section entrances, no hover scaling, no pulsing dots.
- `motion` (Motion for React) is available for the few places that earn it: question transitions in the exam runner, list reorder, layout changes. `prefers-reduced-motion` is honoured globally.

## Components

Primitives live in three places. Use them before writing anything new.

- `src/components/ui/*`: shadcn/ui (Radix) primitives. Button, Input, Select, Dialog, AlertDialog, Sheet, DropdownMenu, Popover, Tooltip, Tabs, Table, Badge, Avatar, Skeleton, Field, InputOTP, Calendar, Chart, Command, Empty, Spinner, Switch, Checkbox, RadioGroup, Textarea, ScrollArea, ToggleGroup, Progress, Pagination, Breadcrumb, Kbd. Cult UI additions: `rolling-number`, `timer`, `sortable-list`, `text-animate`, `animated-number`, `copy-button`.
- `src/components/app/*`: product primitives.
  - `PageHeader`: title, description, actions, optional back link and tabs.
  - `Panel`, `PanelSection`, `DetailList`: the one surface and its inner structure.
  - `StatStrip`: one hairline-divided row of figures per screen, at most six.
  - `Meter`: the signature rule.
  - `StatusBadge`: maps database status strings to tone and label.
  - `TableFrame`, `TableLoadingRows`, `TableEmptyRow`: table chrome and states.
  - `Toolbar`, `SearchInput`: filters above lists.
  - `EmptyState`, `ErrorState`, `ListSkeleton`, `TableSkeleton`, `StatSkeleton`, `PageSkeleton`.
  - `ConfirmDialog`: destructive or irreversible confirmations.
  - `CredentialReveal`: one-time display of generated passwords.
- `src/components/shell/*`: `AppShell`, `SchoolShell` (+ `useSchool()`), `StudentShell`, `Brand`, `NotificationBell`, `ThemeToggle`, `ExamAttemptPreview`.

### Buttons

`default` for the single primary action of a view, `outline` for secondary, `ghost` for toolbar and row actions, `destructive` for delete/deactivate (always behind `ConfirmDialog`). Labels name the action: "Add student", "Publish results", not "Submit" or "OK". Loading: disable and prepend `<Spinner />`.

### Forms

shadcn `Field` / `FieldLabel` / `FieldDescription` / `FieldError` inside `FieldGroup`. Labels above inputs, sentence case, no asterisks; mark optional fields "(optional)" instead. Validate on submit and show the server's message when it is specific. Dialogs hold short forms (≤ 6 fields); longer forms get a page or a `Sheet`.

### Tables

shadcn `Table` inside `TableFrame`. First column is the entity name (with avatar for people). Status as `StatusBadge`. Row actions in a `ghost` icon button opening a `DropdownMenu`. Hide secondary columns below `md`. Loading uses `TableLoadingRows`; empty uses `TableEmptyRow` with the next action; filtered-to-nothing offers "Clear filters".

### Feedback

- Toasts: `import { toast } from 'sonner'`. `toast.success` after a completed action, `toast.error(getUserFriendlyErrorMessage(err, { action }))` on failure. Legacy `useToast()` still works and routes to Sonner.
- Never `alert()`, `confirm()` or `window.location.reload()` to refresh data.

## States

Every data view designs five states: loading (skeleton shaped like the content), empty (says what will appear and how to make it appear, with the action), error (`ErrorState` with retry), success, and forbidden/unavailable when the role lacks access. No spinners in the middle of content areas.

## Data access

- Browser to this app's routes: `api.get/post/patch/put/delete` from `@/lib/api` (same-origin, unwraps `{ success, data }`, throws `AppError` with status, code and server message). `useResource(path)` from `@/hooks/use-resource` for simple loads.
- Server components calling the Express backend with a token: `fetchJson` from `@/lib/api` with an `Authorization: Bearer` header (see `src/lib/student/data.ts`).
- Admin and student self-service endpoints go through `/api/proxy/api/...`.
- API paths, payloads, response shapes and cookie names are contracts. Do not change them from the UI.

## Copy

Plain, specific, calm. Sentence case. No emoji, no exclamation marks, no "Oops". Errors name the problem and the way forward. Empty states teach. Confirmations state the consequence ("They won't be able to sign in until you reactivate them").

## Responsive

Student screens are phone-first from 360 px; the student shell adds a bottom bar on phones. Every screen works at 360 px without horizontal page scroll; wide tables scroll inside `TableFrame`. Exam attempt controls are at least 44 px tall.

## Refused

Gradients, glows, glassmorphism, coloured left-border cards, cards of icon-plus-heading-plus-text as page structure, nested cards, big-number hero tiles, donut/progress rings, emoji or unicode as icons, decorative grids or stripes, display fonts in UI, uppercase tracked labels, eyebrow kickers, fake or sample data shown to real users.
