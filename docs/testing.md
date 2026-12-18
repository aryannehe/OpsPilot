# Testing

## Automated tests

```bash
cd server
npm test
```

- **Stack:** Jest 30 + Supertest 7, against `mongodb-memory-server` running a **single-node replica set**, so the transaction used by incident delete is exercised the same way it runs on Atlas.
- **Isolation:** each suite starts its own in-memory MongoDB. Collections are wiped after every test, so tests never depend on each other or on a local database.
- **Result at last run:** 5 suites, **58 tests, all passing**.

| Suite | What it proves |
|---|---|
| `unit.test.js` | Every allowed and a set of forbidden transitions in the state machine; SLA hours per severity; unknown severity throws |
| `auth.test.js` | Register returns a token with no password hash; client cannot self-assign `admin`; duplicate email → 409; validation → 400 with per-field details; login success; wrong password and unknown email → the same 401; no token / garbage token → 401; `/me` |
| `incidents.test.js` | Create sets `open`, SLA deadline and a `created` audit entry; invalid severity → 400; client cannot set `status`/`createdBy`; unknown id → 404, malformed id → 400; severity change re-derives SLA and is audited; non-owner edit → 403; pagination meta; `limit>100` and bad status → 400; severity/status filters and text search; `sort=severity`; `assignee=me`; `breached=true` |
| `lifecycle.test.js` | Engineer assign/delete → 403; admin delete cascades comments and activity; unassigned engineer status change → 403; assigned engineer allowed; detail returns per-user `allowedTransitions`; non-admin user management → 403; admin self-demotion → 409; `open → resolved` → 409; resolve without root cause → 400; whitespace-only root cause → 400; full lifecycle including reopen with the exact audit sequence; closed incident cannot be edited or reassigned; admin promotes/demotes another admin; a promotion takes effect on the next request without a new token; **two simultaneous status changes: exactly one wins, the other gets 409, and only one audit entry is written**; comment ordering; empty comment → 400 |
| `dashboard.test.js` | Exact counts by status/severity, active critical, active and all-time SLA breaches, MTTR = 180 min for a 2h and a 4h resolution, 50% SLA compliance; empty DB returns zeros/null; knowledge base excludes unresolved incidents and ranks by text match; `similar` endpoint |

### A test-harness issue worth knowing

The MongoDB Node driver 7 loads the `os` module with a dynamic `import('os')`. Jest's CommonJS sandbox can't run that without `--experimental-vm-modules`, so the client metadata was sent without its `driver` section and the server refused the handshake (`Missing required sub-document 'driver'`). Connecting outside Jest worked, which pointed at the sandbox. The fix is limited to the test harness: `tests/setup.js` passes `runtimeAdapters: { os: require('os') }` to `mongoose.connect`.

## Manual test checklist

Run `npm run seed` first. Demo accounts are in the README.

| # | Workflow | Steps | Expected |
|---|---|---|---|
| 1 | Login validation | Submit empty form; then wrong password | Field errors; then "Invalid email or password" |
| 2 | Register | Create a new account | Lands on dashboard as **Engineer**; no Users menu |
| 3 | Session restore | Refresh any page while logged in | Stays logged in (token re-validated by `/auth/me`) |
| 4 | Report | Report incident, severity Critical | Detail page shows SLA deadline 1h after report time, status Open |
| 5 | Similar incidents | Type "checkout pods OOMKilled" in the report title | Sidebar lists the resolved checkout incidents with their fix |
| 6 | Assign (admin) | As admin, choose an assignee | Timeline shows "assigned it to …" |
| 7 | RBAC | Log in as a different engineer and open that incident | No status buttons; message explains only the assignee or an admin can change status |
| 8 | Lifecycle | As assignee: Start investigating → Mark cause identified → Resolve | Only valid next steps are offered at each stage |
| 9 | Resolve rule | Click Resolve, leave fields empty | Confirm is disabled; API also rejects with 400 if called directly |
| 10 | Knowledge base | Resolve with a root cause, then search the KB for a word from it | The incident appears with root cause and fix |
| 11 | Reopen | On a resolved incident click Reopen | Status Investigating, resolved time cleared, "reopened" in the timeline |
| 12 | Overdue | Filter "SLA breached only" | Only incidents with the red Overdue badge |
| 13 | Dashboard | Note the counts, resolve an incident, Refresh | Counts and MTTR change accordingly |
| 14 | Filters in URL | Click a dashboard card | Incident list opens pre-filtered; the URL can be shared |
| 15 | Delete (admin) | Delete an incident | Confirmation prompt, then back to list; detail URL now shows "Incident not found" |
| 16 | Users (admin) | Promote an engineer; try changing your own role | Promotion succeeds; own role selector is disabled (API also returns 409) |
| 17 | 404 | Visit `/does-not-exist` | 404 page with link to dashboard |
| 18 | API down | Stop the API and reload the list | Error state with "Cannot reach the server…" and a Try again button |

## Bugs found and fixed

| Bug | How it was found | Fix |
|---|---|---|
| Transition table allowed `identified → investigating`, which isn't in the specified lifecycle | Reviewing the table against the requirements | Removed; the unit tests list every allowed pair |
| Test DB handshake failed only under Jest (`Missing required sub-document 'driver'`) | Same connection worked in plain Node | Pass the `os` runtime adapter in the test harness (see above) |
| Mongoose 9 deprecates `{ new: true }` on `findOneAndUpdate` | Upgrade notes | `returnDocument: 'after'` |
| Filter bar fields overlapping on medium-width screens | Browser check | Responsive grid breakpoints |
| React lint: `useAsync` dependency list not a literal, and `setState` called synchronously in effects | `oxlint` | `loading` is derived from a request key instead of being set inside the effect |
| Stale token after re-seeding showed a blank session | Browser console showed 401 on `/auth/me` | Client clears the token on 401 and returns to login (already handled, confirmed) |

## Verified in the browser during development

Done against the local build with seeded data: admin login with the demo button; dashboard numbers match `GET /dashboard/stats`; incident list sorted by severity with Overdue badges; resolving the Kafka incident from the detail page (buttons changed to Close/Reopen, root cause panel and timeline updated); similar-incident suggestions while typing a new report.

## Known limitations

- No real-time updates: other users' changes show up on refresh or after the next action. A `409 STALE_STATUS` reloads the incident automatically.
- SLA breach is computed when data is read (a virtual and a query); there is no scheduler sending breach notifications.
- No email/Slack notifications, no file attachments.
- Free-tier hosting (Render) sleeps when idle, so the first request after a pause can take 30–60 seconds.
- JWT is stored in `localStorage` for simplicity; an httpOnly cookie would be safer against XSS.
- No rate limiting on login.
- Text search is keyword-based (MongoDB text index), not semantic.
