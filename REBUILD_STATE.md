# UI rebuild — state at pause

Paused 14 Nov 2026. Both apps typecheck clean (`npx tsc --noEmit` → 0 errors in `frontend/` and `backend/`). Nothing is committed; everything below is in the working tree.

The goal: rebuild every screen on one design system (cool monochrome, dark-first), fix the features that were broken or faked, and change no API contract.

## One schema change needs applying

This rebuild added exactly one migration: `backend/prisma/migrations/20261122094858_add_teacher_workspace_profile`. It only creates the new `TeacherWorkspaceProfile` table — it alters and drops nothing, so it is additive and safe to apply to a database already holding data.

It has been applied to the local scratch database only. **Your real database has not been touched by any of this work.** When you deploy, run `npx prisma migrate deploy` in `backend/` against it, then `npx prisma generate` in both `backend/` and `frontend/` (the frontend's generate fails with `EPERM` while its dev server is running — stop it first). Until that migration is applied, the teacher phone/qualification/experience fields will error at run time; everything else works without it.

## Read these first

| File | What it is |
|---|---|
| `frontend/DESIGN.md` | The visual and interaction contract. Tokens, components, states, what is refused. |
| `frontend/PRODUCT.md` | Product truth: users, roles, terminology, constraints, principles. |
| `frontend/src/app/(school)/students/page.tsx` | Reference screen. Table page done to the standard. |
| `frontend/src/app/(auth)/signup/page.tsx` | Reference screen. Multi-step form with real server errors. |

## Foundation (done)

- **Design tokens** in `src/app/globals.css` for both themes, dark by default via `src/components/theme-provider.tsx`.
- **Component libraries**: shadcn/ui (Radix, `radix-nova` style) in `src/components/ui/`, plus Cult UI additions (rolling-number, timer, sortable-list, text-animate, animated-number, copy-button, stripe-bg-guides, texture-overlay). Motion and Sonner installed.
- **Product primitives** in `src/components/app/`: `PageHeader`, `Panel`/`PanelSection`/`DetailList`, `StatStrip`, `Meter` (the signature element), `StatusBadge`, `TableFrame`/`TableLoadingRows`/`TableEmptyRow`, `Toolbar`/`SearchInput`, `EmptyState`/`ErrorState`/skeletons, `ConfirmDialog`, `CredentialReveal`.
- **Shells** in `src/components/shell/`: `AppShell` (sidebar, header, account menu, phone bottom bar), `SchoolShell` (+ `useSchool()` for role and mode), `StudentShell`, `Brand`, `NotificationBell`, `ThemeToggle`, `ExamAttemptPreview`.
- **Route groups** under `src/app/`: `(marketing)`, `(auth)`, `(onboarding)`, `(school)`, plus `studentdashboard/` and `admin/`. Each group's layout holds the shell and a server-side access check.
- **Helpers**: `src/lib/navigation.ts` (all navigation), `src/lib/api.ts` (`api` same-origin + `fetchJson` backend), `src/lib/format.ts`, `src/lib/client-auth.ts`, `src/hooks/use-resource.ts`.
- **Schema**: `frontend/prisma/schema.prisma` was stale and is now a mirror of the backend schema (it was missing 4 models and several columns).

## Screens rebuilt and verified

| Area | Screens |
|---|---|
| Marketing | `/` landing |
| Auth | sign in, sign up (3-step with the real one-time-code flow), forgot password, first-login reset, token reset |
| Student | all 14 routes: dashboard, exams, exam overview, attempt runner, results, result detail, leaderboard, subjects, timetable, exam schedule, calendar, attendance, announcements, messages, profile, settings, search |
| School | both dashboards (principal and teacher), profile, settings, `/students` (reference) |
| Assessment | exams (list, authoring, detail, results), question bank, teacher results, the legacy tests pages |
| Principal people | students, teachers, admission requests, departments, subjects |
| Principal oversight | announcements, ongoing assessments, exam and question approval queues, institution results |
| Classroom | assignments with rubric grading, study materials, messages, activity log |
| Onboarding | the fork for someone with no workspace, request an institution, request status, join by code, guided setup, coming-soon |
| Principal operations | reports, workspace settings, timetable, leave review |
| Student coursework | assignments list, assignment detail with submission and rubric, study materials |

**Every screen in the product has now been rebuilt.** No page imports the old shell.

Verified by signing in as each role in a real browser and checking HTTP status, console errors, failed API calls, error boundaries, hydration warnings and horizontal overflow — not by trusting agent self-reports. Latest sweeps, all clean: public 5/5, student 14/14, teacher 16/16, principal 20/20, admin 7/7.

Run two sweeps at once and they fight over the shared session file; run them one at a time. On a freshly started dev server the first visit to each route compiles it, and a cold route under load can report a one-off 500 or a stuck loading state. Warm the routes with one sweep, then measure with a second.

## Remaining work

No screen is outstanding, and every area has now been audited. The two that were "built but never written up" — **attendance, classes and the teacher calendar**, and the **platform admin** area — were each given a full pass; what came out of them is in the bug lists below. The admin pass found the most serious defects in the project.

Worth doing next, none of it blocking:

- **Commit.** Nothing in this rebuild is committed.

### Still to be built, in the order I would do them

1. **The parent portal.** The role is wired up everywhere except the screen. `getDashboardPathForRole('parent')` sends parents to `/parentdashboard`, a parent account exists with approved `ParentStudentLink` rows, a student can request or remove a link (`/api/student/parents/*`) and an administrator can approve or reject one (`/api/admin/parent-links/*`) — but **no parent-facing page was ever built**, so until now a parent signed in successfully (HTTP 200, token issued) and landed on "This page could not be found". There is now an honest placeholder at `/parentdashboard` that explains the situation and offers sign-out; it shows no child's data, because the endpoints a parent would need (`/api/student/*`) refuse the role with 403 and the figures would have to be invented. Building the real thing means deciding what a parent may see (attendance, results, fee status, messages to staff?), then adding parent-scoped endpoints that read through `ParentStudentLink` — the link table is the authorization rule, so it has to be enforced server-side, not by filtering in the page.
2. **Revoke an invitation.** No endpoint exists, so neither people screen can offer it, and no dead button was left behind. It is not a one-row delete: an invitation also creates a real `User`, so revoking has to decide whether to soft-delete that account, and the admin invite path writes the `Invite`, the `User` and the memberships outside a transaction, so a failure part-way can already leave an invitation with no usable account. Worth doing together.
3. **Student assignment reads bypass Express.** The student assignment list and detail query Postgres directly from the Next route handler, because the Express endpoints return no marks, feedback or rubric and there is no list route at all. Two layers now know the rule for who may read a submission. Worth consolidating onto Express so one layer owns it — the same reasoning that moved `totalMarks` into `listAvailableExams`.
4. **Consolidate the three results models.** `Result`, `AssessmentResult` and `AssessmentAttempt` all exist, and the student dashboard reads the legacy assessment tables while `/api/exams/*` reads the exam engine. Until they are one model, "a student's results" means different rows depending on which screen is asking.
5. **A real join-code column.** `api/principal/join-request` resolves a workspace by JSON-parsing the `createdBy` column for a `JSON_REQ:` prefix and falling back to the first eight characters of the id. Needs a schema change.
6. **An author column for announcements.** They are stored as `Notification` rows with the author's name in `actionUrl` — a URL field carrying a person. Needs a schema change.
7. **A `workspaceId` on `SchoolLog`.** The workspace detail sheet filters activity by the actor's *current* workspace, so someone who moves workspaces takes their history with them. Needs a schema change.
8. **A naming collision worth renaming:** `/api/student/assignments/:id` resolves a legacy `AssessmentAssignment`, not the homework `Assignment` that the same word means everywhere else.

Two decisions are yours before anyone writes code: the **`timestamptz` migration** and whether to **delete `/superadmin`**. Both are described under "Known issues still open".

## Bugs fixed (backend)

1. **Administrators were locked out of the whole admin API.** `authorizeRoles('ORG_ADMIN')` compared case-sensitively against the stored role `org_admin`, so every `/api/admin/*` call answered 403. The guard is now case-insensitive, and the admin invite flow writes lowercase roles so the column stops accumulating two spellings.
2. **Fabricated student results.** `services/results.service.ts` wrote five invented A-grade `Result` rows into the database for any student with none, guessed exam titles from subject names, and returned a hardcoded table of accuracy, class average, percentile and "insights". Rewritten: stored rows only, with rank and class average computed from the other results for the same exam and per-question counts from the real attempt.
3. **Violation count could be inflated after submission**, and that endpoint skipped the workspace check its siblings perform. Both fixed.
4. **A retried submit returned no score**, so a dropped connection cost the student their result.
5. **Leaderboard returned only the top 20**, so a lower-ranked student saw a rank with no row. They are now appended.
6. **One-time codes failed with a generic 500 when email was unconfigured.** Now: emailed when configured, written to the server log outside production (and returned so the sign-up screen can show it), and a specific error code in production.
7. **Teacher passwords were stored as plaintext in the hash column.** `POST /api/teachers` wrote the raw string into `passwordHash`, so the password was stored in clear text and the account could never sign in, because a bcrypt comparison can never match an unhashed value. Now hashed at the same cost the backend uses.
8. **A student's profile showed invented personal details.** `studentProfile.service.ts` substituted `"R-101"`, `"+1 234-567-8900"`, `"John Doe Sr."` and `"+1 987-654-3210"` for anything the school had not recorded, and returned a whole fake profile when the user was missing. Unrecorded fields are now null, and a missing user is a 404.
9. **The student schedule invented "Live Class" sessions** from a hardcoded weekly pattern, each with the same placeholder meeting link. The product has no live-session feature; the generator and its `nextLiveSession` stat are gone.
10. **Attendance was counted differently for students and staff.** The student endpoint counted only `present` while staff screens counted `late` as attending, so a student saw a lower rate than their own school did. Both now count `present` or `late`.
11. **Student search returned unpublished exams**, whose links then failed to open. Now limited to published exams.
12. **Subjects were derived only from the class's department**, so subjects the class is actually timetabled for were missing. Now the union of both.
13. **Profile photo upload could not work.** The server capped request bodies at 100 kB while the endpoint takes an image as a data URL, and it stored any string it was given without checking. The cap is raised and the photo is validated for type and size.
14. **A hydration mismatch on every school screen**, caused by a tooltip nested inside the account-menu trigger generating different Radix ids on server and client.
15. **The activity log showed raw action names** like `teacher_status_updated`, because the label map covered only six of about thirty action types.
16. **A teacher could skip a principal's approval by importing questions.** `createQuestion` marks a teacher's question `pending`, but `bulkImportQuestions` set nothing, so the schema default `approved` applied. Both paths now follow the same rule.
17. **Sign-in rate limiting locked out whole schools.** The limiter counted every request, success included, against a per-address bucket of 20 per 15 minutes. A campus behind one public address — the normal case for this product — exhausted it in seconds, on exam day. It now counts only failures, keys on the account being tried as well as the address, and keeps a looser per-address ceiling so one network cannot work through many accounts. Verified: 25 consecutive successful sign-ins all pass, 20 wrong passwords on one account then throttle, and other accounts on the same address are unaffected.
18. **Principal-created students got the password `password123` in clear text** (`passwordHash: body.password || 'password123'`), with no workspace membership. That path now goes through the backend directory, which hashes, creates the membership and emails the credential.
19. **Any teacher could approve an admission request**, which moves an account into the workspace and rewrites its role. Now restricted to principals, applied in one transaction, and a decided request cannot be decided twice.
20. **The exam results table could not show status, timing or violations** because the controller dropped those fields from attempts it had already loaded.
21. **A hydration mismatch on every platform-admin screen.** The shell rendered shadcn's `SidebarMenuSkeleton` while the profile loaded, and its placeholder widths come from `Math.random()`, so server and client disagreed. The navigation is static per role and now renders immediately.
22. **The teacher dashboard overflowed horizontally on a phone**, because a grid column could not shrink below its content.
23. **A null payload crashed the page that asked for it.** `api()` used `env.data ?? env`, so a legitimate `data: null` ("no rubric yet") returned the whole envelope, which is truthy. Callers then read fields off it and threw. Now only a missing key falls back.
24. **Archiving an announcement did nothing for its readers.** The flag means archived and only the author can set it, but the student, teacher and dashboard queries ignored it, so an archived notice stayed on every board.
25. **A principal could edit or delete any workspace's announcement**, because the update and delete looked the row up by id alone, with no workspace or type check.
26. **Announcement fan-out reached deactivated users.** Recipients are now filtered to active accounts.
27. **Ongoing assessments read the wrong tables.** It queried the legacy assessment models, so the live exam never appeared, and it fell back to roughly two hundred lines of invented students, scores and focus-loss counts when they were empty.
28. **Institution pass rate counted exams that set no pass mark**, so the figure was meaningless. It is now measured only over attempts whose exam defines one.
29. **The grading sheet could write rubric points but never show the ones already awarded**, because the submissions query left them out. A graded submission looked unmarked when reopened.
30. **A principal in teaching mode could not set work**, because assignment creation refused the role outright instead of following the mode.
31. **The whole onboarding flow was dead.** Requesting a workspace and asking to join an institution both called `requireSchoolAuth`, which throws `NO_WORKSPACE` — the exact condition of every user those screens exist for. There is now a `requireUser()` in `src/lib/school/authz.ts` that resolves the signed-in user without demanding a workspace, and both routes use it.
32. **A student with no workspace landed on the student dashboard and saw a wall of failed requests.** The layout now redirects to onboarding, as the school layout already did.
33. **Onboarding screens fired a profile request that could never succeed**, for the same reason: the endpoint rejects a user with no workspace. Those routes no longer ask.
34. **Onboarding setup wrote fabricated data.** It prefilled invented classes, subjects and a teacher invite for "Dr. John Smith", posted `password: 'password123'` for every teacher, and sent subject names where the backend expects ids, so they were silently ignored. The backend now generates and delivers the credential.
35. **The workspace request stored the requester's role where the name belongs**, and merged the serialized application blob over the real columns, so a crafted blob could shadow the workspace id, name or status.
36. **The request status screen invented a rejection reason and a join code** when the server had neither.
37. **Every student received every study material in the workspace**, including other classes' files and material still marked draft, scheduled or hidden. The list ignored class scope for students and never filtered on visibility, and opening a material or streaming its file by id checked only the workspace. All three now apply the same rule: your own classes or workspace-wide, and only what has actually been released. Verified by flipping a seeded material through draft, hidden and another class and confirming the list, the detail and the file all answer 404.
38. **A student could rewrite work a teacher had already marked**, because the edit guard checked only the deadline. The mark then described work that no longer existed.
39. **Every assignment with a mark total reported as "Graded"** the moment it was handed in, because the status was computed from the assignment's total rather than the student's own mark.
40. **An exam could be rewritten under students who had already sat it.** There was no edit route at all, and the obvious one would have been unsafe: `submitAttempt` recomputes the score and `totalMarks` from the current `ExamQuestion` rows and `startAttempt` recomputes remaining time from the current `durationMinutes`, so changing questions, marks or duration would re-mark finished papers and move the clock on running ones. `PATCH /api/exams/:id` now refuses exactly those three with `409 EXAM_HAS_ATTEMPTS` once any attempt row exists, and leaves title, instructions, subject, type, pass mark and shuffling editable for the exam's whole life. A teacher who replaces the question set of an approved exam sends it back to `pending`; a principal's own edit stays approved. Verified against a seeded exam with 10 attempts: duration 409, questions 409, title 200, and the stored duration unchanged.
41. **A teacher's phone, qualification and experience had nowhere to live**, so the screens asked for them and silently dropped them. They are now a workspace-scoped `TeacherWorkspaceProfile` row rather than `User` columns, because the same person can teach at more than one institution and each principal records their own. Unique on `(userId, workspaceId)`, both foreign keys cascade. The identity write, the profile upsert and the audit row are one transaction, so a failure part-way cannot leave a renamed teacher whose new phone was never stored.
42. **A principal could not re-issue a member's sign-in credentials**, so a teacher or student who lost their temporary password was stuck. `POST /api/school/members/:id/resend-credentials` now issues one, with the same alphabet, bcrypt cost and `generatedPassword`/`credentialDelivery` contract as account creation: emailed when mail is configured, returned once otherwise. It is principal-only, scoped to the caller's workspace, forces `firstLogin`, and revokes every live refresh token in the same transaction so an old device cannot rotate itself past the replaced credential. Verified: a teacher calling it gets 403, another workspace's member 404, the principal's own account 404, and the new password signs in while an audit row is written.
43. **A student could not attach a file to their homework, and whatever string the client sent became the record of what was handed in.** `uploads.controller.ts` refused the role `student` outright, so the submission form was text only; meanwhile `uploadedFiles` was written straight from the request body, so a submission could claim an arbitrary URL — or another student's file — as its own work, and nothing served it either way. Now a student may upload with `purpose=submission` (documents and images, not video) through the same magic-byte verification, private storage root and opaque id as a teacher's upload; `resolveSubmissionFiles` accepts an attachment only when the id names a real `UploadedFile` in this workspace that this same student uploaded; and `GET /api/assignments/submissions/:id/files/:fileId` is the only thing that serves the bytes — to the student who wrote it, a teacher of that class and the workspace's principal, and 404 to everyone else. The student's form, the student's read-only view and the teacher's grading sheet all show the real filename and open the file through that one route. Verified end to end in a browser: picking a file uploads it and shows its name, handing in stores the id, and the student, their teacher and the principal each get the PDF back, while a second student and an id not attached to that submission both get 404. A URL, a made-up id and another user's id are each refused.

A trap worth knowing before adding any field to a validated route: `validateBody` replaces `req.body` with the zod-parsed value, and zod drops keys it was not told about. A field missing from the route's schema never reaches the controller — that is what made the first cut of this refuse every student upload as if `purpose` had never been sent.
44. **An administrator could mint a role that outranked their own.** `PUT /api/admin/users/:id` wrote `role` straight from the request body while `POST /admin/assign-role`, right beside it, validated against an allowlist — so the two endpoints disagreed and the unvalidated one won. Observed: `assign-role` refused `superadmin` with `400 INVALID_ROLE` while the edit path accepted it with `200`, stored it, and the account then reached `GET /api/superadmin/users`, `/settings` and `/workspaces`, all `200` — a route group with no UI and no audit trail. Arbitrary strings (`NOT_A_REAL_ROLE`) were stored verbatim too. Both paths now share one `ASSIGNABLE_ROLES` constant and `normalizeAssignableRole()`, `status` is validated the same way, and a role change is logged as `ROLE_ASSIGNED` with the previous role. Verified: the edit path now returns `400`, the stored role is unchanged, and arbitrary strings are refused.

45. **Four more defects in the admin controller, each of which made a real action impossible or destructive.** `assignPrincipal` compared `role !== 'PRINCIPAL'` against a column storing `principal`, so it refused *every* real principal; `editUser` cleared `Workspace.principalId` whenever the new role `!== 'PRINCIPAL'` — true for the lowercase value the UI sends — so *promoting* someone to principal orphaned every workspace they already led; `deleteUser` and `updateUserStatus` let an administrator delete or deactivate their own account, and the users table's select-all did not exclude the signed-in admin, so selecting the page and pressing Delete removed the administrator doing it (now `400 CANNOT_MODIFY_SELF`); and `DELETE /admin/workspaces/:id` cascaded 17 tables while `User.workspaceId` has no foreign key at all, leaving accounts pointing at a workspace that no longer existed (now refuses a non-empty workspace with `409 WORKSPACE_NOT_EMPTY` and releases dangling users when it does delete). `createWorkspace` is now one transaction, so a failure cannot leave a workspace whose `principalId` names an owner with no membership.

46. **A roster could carry students from another institution.** Two sibling queries resolved students by class membership alone: `getScopedStudents` in `school.controller.ts` and the tutor branch of `getReports` in `reports.controller.ts`. The *classes* were workspace-bound, but membership is a join row, so a `ClassStudent` pointing at a user from another workspace handed over their name and email — and, through `Result`, their marks. Found by closing a gap in my own earlier test: the first probe passed only because no out-of-workspace student happened to be enrolled anywhere. Planting one made `/api/school/students` return them immediately. Both queries now bound the student in their own right (`workspaceId`, `role` case-insensitively, `deletedAt: null`). Verified by creating a student in the second workspace, enrolling them in the teacher's class and giving them a 99/100 result: the roster, the report directory and the tutor report all exclude them, and the demo teacher's own counts are unchanged (12 students, 10 results). The reports directory also gained a workspace+role bound in the same pass — a teacher enrolled as a student is now excluded from it.
47. **A figure the backend owns was being recomputed in front of it.** `listAvailableExams` returned no `totalMarks`, so the Next route handler in front of it queried `ExamQuestion` directly to add one — a second round trip and a second place that had to agree what an exam is worth. The sum now comes from the endpoint that already decides which exams a student may see, and that route handler is a plain proxy again. Verified against SQL for all three seeded exams (40, 20, 100 — all matching).

48. **The question review queue had no count, so the dashboard shipped a hundred rows to display one number.** The principal dashboard fetched up to 100 pending questions and counted the array, which meant it could say no more than "At least 100 in the review queue" once it hit the cap. (`pagination.total` is returned by the list, but the browser's `api()` helper unwraps only `data`, so it never reaches the caller.) `GET /api/questions/count` now answers with `{ total }`, sharing one `buildQuestionWhere` builder with the list so the number cannot drift from the screen it labels. Verified against SQL unfiltered (30), by review status (5) and by subject (10), and it refuses a student with `403 ACCESS_DENIED`. The dashboard now reads 5 with no hedge.

## Bugs fixed (frontend)

- Every public page fired an unauthenticated profile request that could never succeed; the provider now settles as signed-out on public routes.
- The result detail page was unreachable (a relative URL fetched on the server), its API route had **no authentication and no ownership check**, and the results list query had **no student filter**, so every student saw every result in the database.
- The student dashboard claimed "top 10% of your class", a hardcoded 96% attendance and an invented performance trend.
- The student exam engine shipped **correct answers in the client bundle**, graded in the browser, and wrote invented `Result` rows. Removed; the real engine is the attempt runner.
- Autosave silently dropped answers on failure. It now queues per attempt in `localStorage`, retries with backoff, pauses offline and resumes.
- The attempt timer drifted in a throttled background tab; it is now derived from a server-provided deadline.
- Every dropdown menu in the app was pinned to its trigger's width (`w-(--radix-dropdown-menu-trigger-width)`, a rule that belongs on a Select, not a DropdownMenu). On a 32 px icon button that collapsed the menu to its 128 px floor, so longer labels such as "Resend credentials" wrapped onto two lines. Menus now size to their content with a `min-w-36` floor; the two menus that want a set width already declared it explicitly and are unaffected.
- **Clock-dependent rendering caused intermittent hydration mismatches across every panel, and showed some users the wrong day.** Two separate causes, both now closed and both covered by a tool that reproduces them on demand (see below).

  *Relative timestamps.* `formatRelative` is read off the clock, so a value rendered on the server and hydrated a moment later disagrees once its age crosses a boundary ("19 hours ago" becoming "20 hours ago"). That is why a sweep would flag one screen and then pass three runs in a row. All 20 call sites are fixed: the shared `RelativeTime` component (moved to `components/app/relative-time.tsx`, which every admin table already used) declares the drift intentional and carries the exact instant in `dateTime` and its title, and the remaining direct calls mark the element that renders them `suppressHydrationWarning`. The one site that flattened a timestamp into a component prop (`PersonCell secondary`) now passes a `RelativeTime` element instead.

  *"Today".* More serious, because it was wrong rather than merely noisy: the school calendar derived its opening month and selected day, the student calendar its today-highlight, and the student schedule its `Today`/`Tomorrow` group headings, all from `new Date()` during render. The server has its own clock *in its own timezone*, so it did not just disagree at midnight — it rendered the wrong day for every viewer in a different timezone from the server, on every single load. The student schedule was worst: the label was also the group key, so the number of sections and their contents moved, which no amount of `suppressHydrationWarning` can paper over. These now resolve after mount via `useMounted()` (`lib/use-mounted.ts`, which documents the rule), showing a skeleton for the one frame it takes. The school calendar already fetched its events in an effect, so its server-rendered HTML was a skeleton anyway. The student calendar *page* also calls `new Date()`, but it is a server component, so it never hydrates and is fine as it is.

  Verified with `tools/local-verification/clockshift.mjs`, which shifts the **client's** clock forward before any page script runs so every clock-derived string hydrates to a different value than the server sent. That turns a rare flake into a guaranteed failure: `node clockshift.mjs <role> --hours 30`. All five roles come back clean at +5h, +30h and +2000h (which crosses month boundaries). The tool was checked against itself — removing one fix makes it flag that exact route again, and restoring it goes back to clean — so a clean run means something. Note the 15-minute access token: refresh a role's session with `sweep.mjs` immediately before running it, or every route reports a redirect to `/signin`.
- **A principal could open the entire platform admin panel.** `getAllowedDashboardPaths('principal')` listed `/admin` outright, and the admin route group was the only one with no server-side check of its own to catch it. Observed before: `GET /admin*` → `200` on all seven routes as a principal. Both halves are fixed — the list no longer grants it, and `admin/layout.tsx` is now a server component checking the **database** role rather than the token claim. Verified: principal, teacher and student are each redirected to their own dashboard from all seven routes, while the admin still gets in. Every admin *endpoint* already refused them with 403 before and after; the hole was the page shell. The old client layout also fell back to displaying "Administrator · Platform admin" when its profile request failed, telling whoever reached the page they were an admin whether the server agreed or not.
- **Six admin screens asserted a count when the load had failed** — "0 accounts across all workspaces" above an error panel, and "Nothing is waiting for a decision." when nothing was known. All six now fall back to a neutral description, verified by failing every request with a 500. The overview also counted invitations from a different endpoint than the screen it links to, so the tile promised invitations that screen then showed as expired; and the approval dialog claimed an email had been sent when the server only writes an in-app notification.
- **A stale response could land on top of a newer one in attendance.** Delaying the first class's roster and then switching class left the picker reading "Class 11 – B" while the table listed Class 11 – A's students; marking there would have posted class B with class A's student ids. Fixed with a request-id guard plus a `classId|date` key, so "loading" now means "the data on screen does not describe the current selection" and ends deterministically. The report month had the same shape: November's 92% showed under the heading "October 2026" for about 400 ms.
- **Attendance was unusable on a phone** — the three mark buttons were clipped and needed a sideways scroll inside the table, on the screen whose whole purpose is tapping them. The control now sits full width under the student's name below `sm`.
- **An intermittent hydration mismatch on every shell, traced and closed.** The account-menu trigger took its `id` from Radix's `useId`, whose value encodes tree position, and the sidebar renders a different subtree once `useIsMobile()` resolves — so when that resolution landed mid-hydration the trigger sat at a different position on the client than on the server. Measured at 2 loads in 70 before the fix, and the ids were byte-identical every time it fired, which is what gave it away as structural rather than random. Naming the trigger explicitly takes it out of the race: 0 in 160 loads after (60 admin, 60 principal, 40 student), with the menu and its aria wiring still working. This was a *separate* cause from the relative-timestamp mismatches fixed earlier — those were real and are separately proven by `clockshift.mjs`, but they were not the whole story.
- **One long value did not break the school tables.** Worth recording because the first measurement said it did: comparing a `<th>`'s viewport-relative `getBoundingClientRect().right` against a container's local `clientWidth` is meaningless, and it reported a column 289px "out of view". Measured properly (frame `scrollWidth` vs `clientWidth`), a 95-character unbreakable email truncates inside a 493px cell with no sideways scroll on the table or the page. The admin tables *did* have this problem and were fixed there with explicit `max-w-*`; the school tables did not need it, and the speculative caps were reverted.
- **A parent signed in successfully and landed on a 404.** `getDashboardPathForRole('parent')` returns `/parentdashboard`, which did not exist as a route — so a valid account with approved `ParentStudentLink` rows got "This page could not be found" after a clean sign-in (HTTP 200, token issued). There is now an honest page there: it says there is no parent view yet, does not pretend otherwise, shows no child's data, and carries a working sign-out — a parent has no shell, so without one they were stuck on the page with a live session. Verified at 1440 and 390px, and sign-out revokes the session (revisiting the page redirects to `/signin`). The portal itself is item 1 under "Still to be built".

## Known issues still open

- **Timestamps are timezone-ambiguous, and whether that corrupts them depends on the database's timezone.** Every datetime column is `timestamp without time zone`. A write stores the *database session's* wall clock, and Prisma serialises the naive value back out *as UTC* — so the error is exactly the database's timezone offset. Measured on this machine (`Asia/Calcutta`): the true UTC wall clock was `07:24:08` while a naive column stored `12:54:08`, which is then served as `12:54:08Z`, five and a half hours in the future. That is why the admin Users table showed "Joined — in 1 hour" for an account created four hours earlier: the UI was faithful and the API was wrong. On a database whose session timezone is UTC the two coincide and nothing looks broken, which is why this has not bitten in production — it is correct there by luck, not by construction, and any deployment in a non-UTC timezone breaks every relative time in the product at once. The real fix is `@db.Timestamptz` on the columns, which is a migration plus a backfill of existing rows (they hold local wall clock, so `AT TIME ZONE` the old server's zone); pinning the session to UTC fixes new rows only. **Not applied: it changes the owner's schema and rewrites existing data, so it is their call.**
- **`/superadmin/*` is a complete, live, unaudited route group that nothing uses.** Cross-tenant user management, workspace deletion and platform settings, gated only on `authorizeRoles('superadmin')`. No account holds that role, no frontend code calls it, and its 267-line controller writes **no audit rows at all** — so anyone who did reach it could delete institutions and change platform settings leaving no trace. It was reachable until recently: `PUT /admin/users/:id` accepted any role string, including `superadmin` (bug 44). **Recommendation: delete the route group and its controller.** Left in place because removing a whole surface is a product call.

- **`sweep.mjs` cannot tell "still loading" from "not hydrated yet".** Every `(school)` page server-renders `aria-busy="true"` through the shared skeletons in `components/app/states.tsx`, and only clears it after hydration. Playwright's `networkidle` fires at 1–3 s while a loaded machine may not even start the page's own fetches until 6–11 s, so the sweep samples the pre-hydration HTML and reports it. `/attendance` lost that race most often because it needs two sequential round trips before its skeleton can clear; warm, it settles in about 450 ms. Fixing the tool means polling until `aria-busy` clears with a timeout — not removing a real loading state's accessibility attribute to quiet it.
- Announcements are stored as `Notification` rows where `actionUrl` holds the author's name. That needs its own column rather than a URL field carrying a person.
- `api/principal/join-request` resolves a workspace by JSON-parsing the `createdBy` column for a `JSON_REQ:` prefix, falling back to the first eight characters of the id. A real join-code column would make that robust.
- Watch for the self-submitting button trap: a footer action that occupies the same DOM position as a `type="submit"` button gets reused by React, and the click runs the form's default action. Give every footer action an explicit `type="button"` and a key.
- **Attendance counts approved leave in the denominator**, so a student on leave is scored as if the day were available to them. The backend and the UI agree on this, so it is one coherent rule rather than a bug — but it is a product decision worth making deliberately. Changing it means moving `school.controller.ts` and `reports.controller.ts` together. (Separately, "days absent" on a report card no longer counts leave as absence; only `absent` does.)
- Three parallel results models exist (`Result`, `AssessmentResult`, `AssessmentAttempt`), and the student dashboard reads the legacy assessment tables while `/api/exams/*` reads the exam engine.

## Deleted in the cleanup

The 27 components the old interface used, plus the repository-root `prisma/` folder, which held a third stale copy of the schema that nothing read. Everything deleted was confirmed to have no importer first, and both apps typecheck clean afterwards. Recoverable from git if something turns out to be missed.

## Local verification environment

Everything lives in the session scratchpad and writes only to a throwaway database. It never touches the URLs in `backend/.env` or `frontend/.env`.

```
scratchpad/localdb/start.mjs        embedded Postgres on 54329 (user/password/db: edusphere)
scratchpad/localdb/seed-demo.cjs    idempotent demo data, dates relative to run time
scratchpad/localenv-v2.sh           env for backend 5102 / frontend 3102
scratchpad/shots/shoot.mjs          screenshot a list of routes as a given role
scratchpad/shots/sweep.mjs          walk every route for a role, report status/errors/overflow
scratchpad/shots/clockshift.mjs     walk them with the CLIENT clock shifted, to force
                                    clock-dependent hydration mismatches into the open
scratchpad/REBUILD_BRIEF.md         the brief each rebuild agent followed
```

A copy of each tool that is worth keeping lives in `tools/local-verification/`, since the scratchpad is cleared periodically.

`clockshift.mjs` is the one to reach for whenever a sweep reports a hydration warning that will not reproduce:

```bash
cd tools/local-verification
node sweep.mjs principal        # refresh the session first — the access token lives 15 minutes
node clockshift.mjs principal --hours 30
```

It shifts only the browser's clock, and only before page scripts run, so the server renders at the real time and the client hydrates at the shifted one. Anything derived from the clock then mismatches on every run instead of once a fortnight. Without the session refresh immediately before it, every route just reports a redirect to `/signin`.

To bring it back up:

```bash
node scratchpad/localdb/start.mjs                      # database
source scratchpad/localenv-v2.sh
(cd backend && npx nodemon --watch src --ext ts --exec "npx ts-node --transpile-only src/server.ts")
source scratchpad/localenv-v2.sh && NEXT_DIST_DIR=.next-v2 \
  (cd frontend && npx next dev -p 3102)
```

Demo accounts, password `Demo1234` for all: `admin@demo.local` (platform admin), `principal@demo.local`, `teacher@demo.local`, `student@demo.local`, plus 24 students, 3 more teachers, a second workspace and applicants with no workspace (`rajesh.gupta@demo.local`, `deepak.verma@demo.local`, `ishita.banerjee@demo.local`).

Notes on that database: timestamps are `timestamp without time zone` read as UTC, so raw SQL must send ISO strings; the cluster is WIN1252, so non-Latin characters fail on insert; sign-in is rate limited to 20 requests per 15 minutes per IP and counts failures.

## How to resume

1. Bring the environment up as above and re-run the demo seed so the "live now" exam reopens.
2. Pick an unrebuilt area, read `DESIGN.md` and the reference screens, and rebuild it against the real API.
3. Check it with `sweep.mjs` for that role at 1440 and 390 px in both themes, and look at the screenshots.
4. Delete the orphaned files once nothing imports them.
