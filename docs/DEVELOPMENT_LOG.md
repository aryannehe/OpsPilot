# Development log

The order the project was built in, what each step produced, and the reasoning. The commit table at the end is generated from `git log`.

## Approach

1. **Backend first, thin layers.** Domain constants, the four models and the pure rule modules (state machine, SLA) came first, because everything else depends on them and they're easy to unit-test.
2. **Auth before features**, so every incident route could be written behind `auth` and tested with real tokens.
3. **One service per concern.** `incidentService` owns permissions and the lifecycle, `dashboardService` owns analytics, and `knowledgeBaseService` owns search. Controllers stay thin.
4. **Smoke test against a real MongoDB** with seeded data before writing the test suite, to catch schema or index problems early.
5. **Automated tests on an in-memory replica set**, written against the HTTP API with Supertest so they test what the client actually uses.
6. **Client last**, page by page. The detail page renders only what the API's `permissions` object allows.
7. **Browser check** of the main flows, then documentation.

## Step by step

| # | Step | Output | Notes |
|---|---|---|---|
| 1 | Tooling check | Node 22, npm 10, Git 2.51, VS Code 1.150, local MongoDB 8.2 | Existing repo had only the README |
| 2 | Install Code0 | `frigga.code0` v2.3.5 | Marketplace search for "code0" first returned an unrelated theme with the same name; the right one is publisher **Frigga Labs** |
| 3 | Repo hygiene | `.gitignore`, `.gitattributes` (LF), `.env.example`, `.vscode/extensions.json` | |
| 4 | Express skeleton | `app.js`, `server.js`, `ApiError`, `errorHandler`, `notFound`, response envelope | One error shape from day one |
| 5 | Models | User, Incident (virtual `slaBreached`, `severityRank`, weighted text index), Comment, ActivityLog | |
| 6 | Rule modules | `stateMachine.js`, `sla.js` | First draft allowed `identified → investigating`. Removed to match the documented lifecycle exactly |
| 7 | Auth | JWT middleware, `requireRole`, Joi `validate`, register/login/me | Register strips `role`: self-signup is always engineer |
| 8 | Incidents | Service with permissions, lifecycle, SLA, optimistic concurrency, transactional delete; routes; comments; activity | |
| 9 | Library upgrades | Mongoose 9 → `returnDocument: 'after'`; dotenv 18 → `quiet: true` | |
| 10 | Dashboard | Single `$facet` aggregation | |
| 11 | Knowledge base + users | Text-ranked KB, similar-incident endpoint, role management with last-admin guard | |
| 12 | Seed | 4 users, 10 incidents with history, comments and audit trail | Inserted through the driver so historic `createdAt` values survive |
| 13 | Smoke test | Login, dashboard, filtered list, breached filter, KB, 404 via curl | Numbers checked by hand against the seed |
| 14 | Test harness | `MongoMemoryReplSet`, helpers | Fixed a Jest-only driver handshake failure (see testing.md) |
| 15 | Tests | 55 tests in 5 suites, all passing | |
| 16 | Client scaffold | Vite + React + Tailwind 4 | Tailwind 4 needs `@utility` (not `@layer components`) for classes that are reused with `@apply` |
| 17 | Client core | axios instance, AuthContext, `useAsync`, `useDebounce`, formatters | |
| 18 | Pages | Login/Register, Dashboard, Incidents, Report, Detail, Knowledge base, Users, 404 | |
| 19 | Browser check | Resolved a seeded incident through the UI; checked similar-incident suggestions | Fixed a cramped filter bar on medium screens |
| 20 | Docs + deploy config | This folder, `render.yaml`, SPA rewrites | |

## Commits

| Time (IST) | Commit | Message |
|---|---|---|
| 12:54 | `8002af2` | Initial commit |
| 12:54 | `e12c0de` | Updated Readme |
| 13:07 | `50b326e` | chore: add gitignore, env template and recommend Code0 extension |
| 13:07 | `b180a67` | feat(server): express app with helmet, cors, central error handler and response envelope |
| 13:08 | `97b1442` | chore: normalise line endings with gitattributes |
| 13:08 | `8d45e75` | feat(models): user schema with bcrypt hashing and domain constants |
| 13:08 | `0a09d45` | feat(models): incident schema with derived SLA breach flag and text index |
| 13:08 | `9df55fd` | feat(models): comment and append-only activity log schemas |
| 13:08 | `2a91b22` | feat(core): incident status state machine with explicit transition table |
| 13:08 | `7f95056` | feat(core): SLA deadline calculation from severity |
| 13:08 | `41bb74f` | fix(core): restrict identified to resolved only, matching the documented lifecycle |
| 13:08 | `c82fc25` | feat(auth): JWT auth middleware and role guard |
| 13:08 | `47693ff` | feat(validation): Joi request validation middleware |
| 13:08 | `d9ad75e` | feat(auth): register, login and /me endpoints |
| 13:09 | `ade54cb` | feat(audit): activity log service and severity rank for sorting |
| 13:09 | `32832e0` | feat(incidents): incident service with permissions, lifecycle enforcement and SLA |
| 13:10 | `80fa79e` | feat(incidents): CRUD, assign and status routes with validation |
| 13:10 | `03d4268` | feat(incidents): comments and activity timeline endpoints |
| 13:10 | `1f7b88c` | build(server): add express, mongoose, jwt, joi and test dependencies |
| 13:10 | `44c7955` | refactor: use returnDocument option and quiet dotenv for mongoose 9 / dotenv 18 |
| 13:10 | `9ddc733` | feat(dashboard): single $facet aggregation for counts, SLA breaches, MTTR and workload |
| 13:10 | `fa10d73` | feat(kb): knowledge base search over resolved incidents with similar-incident lookup |
| 13:10 | `e2d19ed` | feat(users): admin user management with last-admin protection |
| 13:11 | `69430d8` | feat(seed): demo users and realistic incident history with audit trail |
| 13:18 | `b461003` | test: in-memory replica set harness, state machine/SLA unit tests and auth API tests |
| 13:18 | `3596d19` | test: incident CRUD, validation, search, filter, sort and pagination |
| 13:18 | `68a7c90` | test: RBAC, lifecycle transitions, comments, dashboard aggregation and knowledge base |
| 13:19 | `5fc52d5` | build(client): scaffold React + Vite with Tailwind CSS |
| 13:20 | `4329ec9` | feat(client): axios API layer with token injection and normalised errors |
| 13:20 | `b9e9a24` | feat(client): auth context, async data hook and formatting helpers |
| 13:20 | `9d564fd` | feat(client): layout, protected routes, badges, pagination and loading/empty/error states |
| 13:20 | `90ac03d` | feat(client): login and register with client-side validation and demo logins |
| 13:21 | `bd133cc` | feat(client): dashboard with KPI cards, severity/status breakdown, MTTR and activity feed |
| 13:21 | `541651d` | feat(client): incident list with URL-driven search, filters, sorting, pagination and overdue badges |
| 13:21 | `03350c6` | feat(client): report incident form with SLA hints and similar past incident suggestions |
| 13:22 | `707561b` | feat(client): incident detail with server-driven status actions, resolve form, edit, assignment, comments and timeline |
| 13:23 | `1ae9754` | feat(client): knowledge base search over resolved incidents |
| 13:23 | `36b7c53` | feat(client): admin user management page |
| 13:23 | `1d094a1` | feat(client): wire routes with protected and admin-only sections |
| 13:23 | `41a3f45` | fix(client): responsive filter bar layout on medium screens |
| 13:24 | `934ce8a` | docs: architecture, layers and request flow diagrams |
| 13:25 | `db44eac` | docs: API reference with sample requests, responses and error codes |
| 13:25 | `1bf8916` | docs: testing strategy, coverage map, manual checklist and known limitations |
| 13:26 | `51e2bd1` | docs: full project documentation with use case, DFD, ER diagrams and algorithms |
| 13:27 | `e72210f` | docs: Code0 setup record and activity log template |
| 13:27 | `d8e0b44` | build: Render blueprint for API, SPA rewrites for client hosting, per-app env examples |
| 13:27 | `32a4286` | docs(readme): demo accounts, seed step, real structure, test results and Code0 setup |
