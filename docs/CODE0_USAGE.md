# Code0 usage log

Code0 ("CodeZero AI IDE", publisher **Frigga Labs**, extension id `frigga.code0`) is Frigga's VS Code extension for understanding a codebase: a repository/code graph, function tracing, a task planner, chat that knows the repository, and Git history/blame.

This file is the running record of how it was used on OpsPilot. **Each activity's "What Code0 showed" and "Outcome" are filled in only from a real Code0 session, with a screenshot saved under `screenshots/code0/`.** Activities 1, 2 and 5 were done on 2026-12-18 with the repository indexed at commit `40c81c0`. Activities 3 and 4 need Code0 Chat and are still pending.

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

## Activity 3: Dependency analysis before a refactor ⏳ pending (needs Code0 Chat)

- **Task:** Before changing how SLA is computed (for example, adding business-hours SLAs), find every place that depends on `computeSlaDueAt` and on the breach rule.
- **Code0 feature / prompt:** `CodeZero: Graph` centred on `services/sla.js`, then Chat: *"What would be affected if computeSlaDueAt changed its signature? Where else is the SLA breach condition implemented?"*
- **Verify against:** callers are `incidentService.create`, `incidentService.update` and `seed/seed.js`. The breach rule is implemented three times on purpose (the `Incident` virtual, `incidentService.buildFilter`, and the `dashboardService` `$facet`); see PROJECT_DOCUMENTATION §6.3.
- **What Code0 showed:** _to fill in_
- **What I verified:** _to fill in_
- **Outcome:** _to fill in (for example: extract the breach `$match` into one shared helper)_
- **Evidence:** `screenshots/code0/03-sla-dependencies.png`

## Activity 4: Debugging an RBAC question ⏳ pending (needs Code0 Chat)

- **Task:** Check the scenario "can an engineer change the status of an incident assigned to someone else?" and find exactly where it is blocked.
- **Code0 feature / prompt:** Chat: *"Where is it enforced that only the assignee or an admin can change an incident's status? Is there any route that bypasses it?"*
- **Verify against:** `incidentService.canChangeStatus`. Also check that `PATCH /incidents/:id` (field edits) uses the separate `canEdit` rule and cannot change `status`, because the Joi `update` schema has no `status` key and `stripUnknown` removes it.
- **Reproduce:** log in as `priya@opspilot.dev` and `PATCH /api/incidents/<rahul's incident>/status` → expect 403.
- **What Code0 showed:** _to fill in_
- **What I verified:** _to fill in_
- **Outcome:** _to fill in_
- **Evidence:** `screenshots/code0/04-rbac-debug.png`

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
