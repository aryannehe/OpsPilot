# Code0 usage log

Code0 ("CodeZero AI IDE", publisher **Frigga Labs**, extension id `frigga.code0`) is Frigga's VS Code extension for understanding a codebase: a repository/code graph, function tracing, a task planner, chat that knows the repository, and Git history/blame.

This file is the running record of how it was used on OpsPilot. **Each activity's "What Code0 showed" and "Outcome" are filled in only from a real Code0 session, with a screenshot saved under `screenshots/code0/`.** An activity with no screenshot hasn't been done yet.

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

## Activity 1: Planning the module layout

- **Task:** Confirm the backend is cleanly layered (routes → middleware → controllers → services → models) and that no controller holds business logic.
- **Code0 feature / prompt:** `CodeZero: Graph` on `server/src`, then Chat: *"Which files under server/src/controllers contain business rules instead of delegating to services?"*
- **Verify against:** each file in `server/src/controllers/` should be a thin `asyncHandler` that calls exactly one service function. Business rules live in `server/src/services/incidentService.js`, `stateMachine.js` and `sla.js`.
- **What Code0 showed:** _to fill in_
- **What I verified:** _to fill in_
- **Outcome:** _to fill in_
- **Evidence:** `screenshots/code0/01-module-graph.png`

## Activity 2: Feature tracing: "change incident status"

- **Task:** Trace the request from route to database and audit log, and confirm every guard runs in the right order.
- **Code0 feature / prompt:** `CodeZero: Functions` on `changeStatus`, then Chat: *"Trace PATCH /api/incidents/:id/status from the route to the database write and list every check that can reject it."*
- **Expected chain to compare against:** `routes/incidentRoutes.js` → `middleware/auth.js` → `middleware/validate.js` (Joi `status` schema) → `controllers/incidentController.changeStatus` → `services/incidentService.changeStatus` → `canChangeStatus` (403) → `stateMachine.canTransition` (409) → resolve fields check (400) → `Incident.findOneAndUpdate({_id, status: from})` (409 STALE_STATUS) → `activityService.log`.
- **What Code0 showed:** _to fill in_
- **What I verified:** run `npx jest tests/lifecycle.test.js`; every branch above has a test.
- **Outcome:** _to fill in_
- **Evidence:** `screenshots/code0/02-status-trace.png`

## Activity 3: Dependency analysis before a refactor

- **Task:** Before changing how SLA is computed (for example, adding business-hours SLAs), find every place that depends on `computeSlaDueAt` and on the breach rule.
- **Code0 feature / prompt:** `CodeZero: Graph` centred on `services/sla.js`, then Chat: *"What would be affected if computeSlaDueAt changed its signature? Where else is the SLA breach condition implemented?"*
- **Verify against:** callers are `incidentService.create`, `incidentService.update` and `seed/seed.js`. The breach rule is implemented three times on purpose (the `Incident` virtual, `incidentService.buildFilter`, and the `dashboardService` `$facet`); see PROJECT_DOCUMENTATION §6.3.
- **What Code0 showed:** _to fill in_
- **What I verified:** _to fill in_
- **Outcome:** _to fill in (for example: extract the breach `$match` into one shared helper)_
- **Evidence:** `screenshots/code0/03-sla-dependencies.png`

## Activity 4: Debugging an RBAC question

- **Task:** Check the scenario "can an engineer change the status of an incident assigned to someone else?" and find exactly where it is blocked.
- **Code0 feature / prompt:** Chat: *"Where is it enforced that only the assignee or an admin can change an incident's status? Is there any route that bypasses it?"*
- **Verify against:** `incidentService.canChangeStatus`. Also check that `PATCH /incidents/:id` (field edits) uses the separate `canEdit` rule and cannot change `status`, because the Joi `update` schema has no `status` key and `stripUnknown` removes it.
- **Reproduce:** log in as `priya@opspilot.dev` and `PATCH /api/incidents/<rahul's incident>/status` → expect 403.
- **What Code0 showed:** _to fill in_
- **What I verified:** _to fill in_
- **Outcome:** _to fill in_
- **Evidence:** `screenshots/code0/04-rbac-debug.png`

## Activity 5: Finding untested paths

- **Task:** Find service branches that no test exercises.
- **Code0 feature / prompt:** `CodeZero: Tasks` or Chat: *"List the branches in services/incidentService.js and services/userService.js and say which ones tests/ does not cover."*
- **Verify against:** `npx jest --coverage` in `server/`.
- **Known candidates to compare:** the standalone-MongoDB fallback in `incidentService.remove`; the `STALE_STATUS` race (needs two concurrent requests); `LAST_ADMIN` in `userService.changeRole`.
- **What Code0 showed:** _to fill in_
- **What I verified:** _to fill in_
- **Outcome:** _to fill in (tests added, or the gap accepted and why)_
- **Evidence:** `screenshots/code0/05-test-gaps.png`

---

## Reflection (write after the activities)

- Where Code0 saved time:
- Where its answer was wrong or incomplete, and how I caught it:
- What I would use it for next:
