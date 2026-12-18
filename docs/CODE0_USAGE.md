# Code0 usage log

Code0 ("CodeZero AI IDE", publisher **Frigga Labs**, extension id `frigga.code0`) is Frigga's VS Code extension for understanding a codebase: a repository/code graph, function tracing, a task planner, chat that knows the repository, and Git history/blame.

This file is the running record of how it was used on OpsPilot. **Each activity's "What Code0 showed" and "Outcome" are filled in only from a real Code0 session, with a screenshot saved under `screenshots/code0/`.** All five activities were done on 2026-12-18 with the repository indexed at commit `40c81c0`.

## Setup record

| Item | Value |
|---|---|
| Extension | CodeZero AI IDE `frigga.code0` v2.3.5 |
| Installed | 2026-12-18, via `code --install-extension frigga.code0` |
| Repo recommendation | `.vscode/extensions.json` recommends `frigga.code0`, so anyone opening the repo is prompted to install it |
| Features available | `CodeZero: Graph` (code graph), `CodeZero: Functions` (tracing), `CodeZero: Tasks`, `CodeZero: Chat`, `CodeZero: Git Tree`, `CodeZero: Toggle Inline Blame`, repository indexing |
| First step | `CodeZero: Sign In`, then `Code Zero: Show Indexing Status` until the OpsPilot repo is indexed |

## How each activity is recorded

| Field | Meaning |
|---|---|
| Task | What I was trying to do |
| Code0 feature / prompt | The exact command or question |
| What Code0 showed | Summary of its answer or graph, in my words |
| What I verified | How I checked it myself (file, test, request) |
| Outcome | What changed in the code or plan, or why I disagreed |
| Evidence | Screenshot path |

---

## Activity 1: Checking the module layering ✅ done

- **Task:** Confirm the backend is cleanly layered (routes → controllers → services → models) and that no controller reaches into the models directly.
- **Code0 feature:** `CodeZero → Graph`, **Modules** view, after adding the repo with `Code Zero: Add a Repository to Your Team's Graph` (indexed at commit `40c81c0`).
- **What Code0 showed:** 18 module nodes and 32 edges in two separate clusters, `client` and `server`, with no service-to-service edges. Server dependencies, with arrows pointing at what is depended on:
  - `routes` → `controllers`, `middleware`, `validators`, `constants`
  - `controllers` → `services`, `server/src/utils`
  - `services` → `models`, `constants`, `config`, `utils`
  - `middleware` → `models`, `config`, `utils`
  - `models` → `constants`; `validators` → `constants`
  - `seed` → `models`, `services`, `config`
- **What was verified independently:** the `require` statements in every folder were listed and compared with the graph. They match edge for edge, and `grep` confirms no controller imports `models`.
- **Outcome:** the layering holds. Code0 also surfaced one cross-layer edge worth explaining, `middleware → models`. It comes from `middleware/auth.js` loading the `User` on every request, which is intentional (role changes take effect immediately, see PROJECT_DOCUMENTATION §6.7), so no change was made.
- **Evidence:** `screenshots/code0/01-module-graph.jpg`

## Activity 2: Feature tracing: incident routes ✅ done

- **Task:** Trace what an incident request passes through, and confirm every guard is wired on the route.
- **Code0 feature:** `CodeZero → Functions`. Code0 detected the framework as **Express** and listed **13 features**, including `server/src/routes` with **10 routes**.
- **What Code0 showed:** the trace for `server/src/routes` has 5 entry files (`dashboardRoutes`, `authRoutes`, `incidentRoutes`, `knowledgeBaseRoutes`, `userRoutes`). They go through `auth.js`, `requireRole.js`, `validate.js`, the Joi validators (`incident.js`, `common.js`) and the controllers (`incidentController`, `commentController`, `authController`, `dashboardController`, `knowledgeBaseController`, `userController`), with `index.js` and `app.js` as the mount points.
- **What was verified independently:** `routes/incidentRoutes.js` imports exactly `incidentController`, `commentController`, `auth`, `requireRole`, `validate`, `validators/incident` and `validators/common`, which matches the trace.
- **Limitation found:** the trace is import-level and stops at the controllers. It doesn't show the business guards inside `incidentService.changeStatus` (403 permission → 409 state machine → 400 resolve fields → 409 stale write). Those were checked with `npx jest tests/lifecycle.test.js`, where every branch has a test. The **"Name all 13 features"** button (which uses Copilot) failed with "Could not name this — GitHub…", so the features kept their folder names.
- **Outcome:** route wiring confirmed. Admin-only routes (`assign`, `delete`) are guarded by `requireRole` at the route level, and status changes are guarded in the service.
- **Evidence:** `screenshots/code0/02-routes-trace.jpg`

## Activity 3: Dependency analysis before changing SLA logic ✅ done

- **Task:** Before changing how SLA deadlines are computed (for example, business-hours SLAs), find everything that depends on `computeSlaDueAt` and every place the breach rule is implemented.
- **Code0 feature / prompt:** Chat (Copilot provider, Code-Zero agent): *"What would be affected if computeSlaDueAt in services/sla.js changed its signature? Where else is the SLA breach condition implemented?"* Code0 ran read-only commands (`git status`, `Get-Content`, `rg`), each approved by hand, and answered in 1m 11s.
- **What Code0 showed:**
  - Three production call sites: incident creation (`incidentService.js:120`, uses the default start time), severity updates (`incidentService.js:145`, passes the original `createdAt`) and seeding (`seed.js:133`, passes a historical `createdAt`). The unit tests call it with one and two arguments.
  - Existing incidents store `slaDueAt`, so changing the signature alone would **not** recalculate deadlines already saved. A data migration would be needed.
  - The breach rule lives in **four** places: `models/Incident.js:31-34` (the `slaBreached` virtual), `services/incidentService.js:70-75` (the `breached=true` filter), `services/dashboardService.js:28-34` (dashboard counts; the compliance calculation is at line 52) and `services/knowledgeBaseService.js:9` (the knowledge-base breach flag).
- **What was verified independently:** `grep -rn computeSlaDueAt` and reading each cited line. Every file and line number was correct.
- **Outcome:** Code0 was **more complete than the project docs**, which listed three breach implementations and missed the knowledge-base one and the compliance calculation. PROJECT_DOCUMENTATION §6.3 was corrected. The migration point about stored `slaDueAt` values was added to the docs as a constraint on any future SLA change. Pulling the breach rule into one shared helper is noted as the next refactor, and not done now because all four copies are covered by tests and agree.
- **Evidence:** `screenshots/code0/03-sla-dependencies.jpg`

## Activity 4: Debugging an RBAC question ✅ done

- **Task:** Answer "can an engineer change the status of an incident that isn't theirs?" and check whether any route bypasses the rule.
- **Code0 feature / prompt:** Chat (Copilot provider, Code-Zero agent): *"Where is it enforced that only the assignee or an admin can change an incident's status? Can any route bypass it?"* Code0 spawned its **Security Reviewer** sub-agent, which traced the HTTP paths in 1m 35s.
- **What Code0 showed:** the rule is checked by `canChangeStatus` and enforced in `changeStatus` in `incidentService.js`, and the authenticated status route calls that service. Code0 found **no bypass**: `PATCH /incidents/:id` doesn't accept `status` because unknown fields are stripped, and creating an incident always sets the status to `open`. It also noted that existing lifecycle tests cover a non-assignee getting 403, and that it examined the local checkout, uncommitted files included.
- **What was verified independently:** `canChangeStatus` is at `incidentService.js:31` and is called at line 190, before any transition logic. The `update` Joi schema has no `status` key, `validate.js:13` sets `stripUnknown: true`, and `create` hard-codes `status: 'open'` (line 118). The test `engineer not assigned cannot change status -> 403` exists (`lifecycle.test.js:45`).
- **Outcome:** all of Code0's claims were confirmed and no code change was needed. Its point about field stripping is the key defence, because without `stripUnknown` the edit route *would* be a bypass. That is now called out in PROJECT_DOCUMENTATION's security notes as a guard that must not be removed.
- **Evidence:** `screenshots/code0/04-rbac-debug.jpg`

## Activity 5: Reviewing the test-gap fix ✅ done

- **Task:** After the role-management and concurrency paths were found to be untested, review the commit that adds those tests.
- **Code0 feature:** `CodeZero → Git Tree`, commit `5b2a08f`.
- **What Code0 showed:** "test: role promotion/demotion and concurrent status change race". 1 file changed, `server/tests/lifecycle.test.js`, **+28 / −0**. The test-only change touches no production code.
- **What was verified independently:** `npm test` gives 5 suites, **58 tests passing** (55 before the commit). The concurrency test fires two status changes at once and asserts exactly one 200, one 409, and a single audit entry.
- **Remaining gap (accepted):** `LAST_ADMIN` in `userService.changeRole` can't be reached through the API, because a different admin can only demote someone while there are at least two admins. It stays as a defensive guard.
- **Evidence:** `screenshots/code0/05-git-tree-test-commit.jpg`

---

## Reflection (write after the activities)

- Where Code0 saved time:
- Where its answer was wrong or incomplete, and how I caught it:
- What I would use it for next:
