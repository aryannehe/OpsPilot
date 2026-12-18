# OpsPilot: Complete Project Documentation

This is the single reference for how OpsPilot is built and why: requirements, architecture, data model, algorithms, every API connection, diagrams, the build steps in order, and the design decisions behind them. Shorter companion documents:

- [architecture.md](architecture.md): layers and request flow
- [api.md](api.md): every endpoint with sample request/response
- [testing.md](testing.md): automated and manual tests, known limitations
- [CODE0_USAGE.md](CODE0_USAGE.md): log of Code0-assisted activities
- [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md): step-by-step build log mapped to commits

---

## 1. Problem and scope

Engineering teams need one place to report an outage, decide who owns it, follow it through investigation to a fix, and learn from it afterwards. OpsPilot covers that lifecycle:

1. **Report**: anyone can log an incident with a severity and an affected service.
2. **Own**: an admin assigns it to an engineer.
3. **Work**: the assignee moves it through a fixed lifecycle while the team comments.
4. **Resolve**: closing the loop *requires* a root cause and a resolution.
5. **Learn**: resolved incidents become a searchable knowledge base, and new reports get "similar past incidents" suggestions.
6. **Measure**: the dashboard shows load, SLA breaches and mean time to resolve.

**Out of scope on purpose:** real-time sockets, email/Slack notifications, LLM features, Kubernetes integration, file uploads. They take a lot of time to build and don't change the core engineering.

## 2. Technology stack

| Concern | Choice | Why |
|---|---|---|
| Frontend | React 19 + Vite 8 | Fast dev server, simple SPA build |
| Styling | Tailwind CSS 4 (`@tailwindcss/vite`) | Utility classes, small reusable `@utility` set (`card`, `btn-primary`, `input`…) |
| Routing | react-router-dom 7 | Nested layout and protected routes |
| HTTP client | axios | Interceptors for the token and for normalising errors |
| Backend | Node.js 22 + Express 5 | Express 5 forwards rejected promises to the error handler |
| Database | MongoDB 8 | Document model fits incidents; `$facet` and text indexes cover analytics and search |
| ODM | Mongoose 9 | Schemas, validation, virtuals, hooks, populate |
| Auth | jsonwebtoken (HS256) + bcryptjs (cost 10) | Stateless sessions; bcryptjs is the pure-JS bcrypt implementation (same algorithm and hash format, no native build step on Windows/Render) |
| Validation | Joi 18 | Declarative schemas, conversion of query strings, strip unknown keys |
| Security headers | helmet, cors | Sensible defaults, CORS limited to `CLIENT_URL` |
| Tests | Jest 30, Supertest 7, mongodb-memory-server 12 | Real HTTP and a real (in-memory) MongoDB replica set |
| AI assistant | Code0 VS Code extension (`frigga.code0`) | Code understanding, feature tracing and planning |

## 3. Users and use cases

Two roles: **Admin** and **Engineer**. Everyone who registers is an engineer; only an admin can promote.

```mermaid
flowchart LR
    E((Engineer))
    A((Admin))
    subgraph OpsPilot
      UC1([Register / Log in])
      UC2([View dashboard])
      UC3([Report incident])
      UC4([Search / filter incidents])
      UC5([View incident + timeline])
      UC6([Comment on incident])
      UC7([Edit own or assigned incident])
      UC8([Change status of assigned incident])
      UC9([Resolve with root cause + fix])
      UC10([Search knowledge base])
      UC11([Assign / reassign incident])
      UC12([Change status of any incident])
      UC13([Delete incident])
      UC14([Manage user roles])
    end
    E --- UC1 & UC2 & UC3 & UC4 & UC5 & UC6 & UC7 & UC8 & UC10
    UC8 -. includes .-> UC9
    A --- UC1 & UC2 & UC3 & UC4 & UC5 & UC6 & UC7 & UC10
    A --- UC11 & UC12 & UC13 & UC14
    UC12 -. includes .-> UC9
```

### Permission matrix (enforced in the API, mirrored in the UI)

| Action | Admin | Engineer | Where enforced |
|---|:-:|:-:|---|
| View dashboard, incidents, timeline, KB | ✓ | ✓ | `auth` middleware |
| Report incident, comment | ✓ | ✓ | `auth` middleware |
| Edit incident fields | ✓ | reporter or assignee | `incidentService.canEdit` |
| Change status | ✓ | assignee only | `incidentService.canChangeStatus` |
| Assign | ✓ | — | `requireRole('admin')` on route |
| Delete | ✓ | — | `requireRole('admin')` on route |
| List users / change roles | ✓ | — | `requireRole('admin')` on route |

## 4. Data model

### Entity relationships

```mermaid
erDiagram
    USER ||--o{ INCIDENT : "reports (createdBy)"
    USER |o--o{ INCIDENT : "is assigned (assignee)"
    INCIDENT ||--o{ COMMENT : has
    USER ||--o{ COMMENT : writes
    INCIDENT ||--o{ ACTIVITYLOG : "audited by"
    USER ||--o{ ACTIVITYLOG : "acts in"

    USER {
      ObjectId _id
      string name
      string email UK "lowercase"
      string passwordHash "select:false"
      enum role "admin | engineer"
      date createdAt
    }
    INCIDENT {
      ObjectId _id
      string title "5-140"
      string description
      enum severity "critical|high|medium|low"
      number severityRank "1-4, for sorting"
      enum status "open|investigating|identified|resolved|closed"
      string service "lowercase"
      ObjectId assignee FK "nullable"
      ObjectId createdBy FK
      date slaDueAt
      date resolvedAt "nullable"
      date closedAt "nullable"
      string rootCause
      string resolution
      date createdAt
    }
    COMMENT {
      ObjectId _id
      ObjectId incidentId FK
      ObjectId author FK
      string body "1-2000"
      date createdAt
    }
    ACTIVITYLOG {
      ObjectId _id
      ObjectId incidentId FK
      ObjectId actor FK
      enum action
      mixed from
      mixed to
      date timestamp
    }
```

### Why references and not embedding

- **Comments** are a separate collection rather than an array inside the incident: they grow without limit, are paginated and loaded separately from the incident, and keeping them out keeps the incident document small for list queries.
- **ActivityLog** is separate and **append-only**: there is no update or delete route for it. It is the audit record, and it also feeds the dashboard's global "recent activity" feed, which embedding would make expensive.
- **assignee / createdBy** are references so a user's name change is reflected everywhere; `populate` fills them in.

### Indexes

| Collection | Index | Serves |
|---|---|---|
| users | `{ email: 1 }` unique | Login lookup, duplicate prevention |
| incidents | `{ status: 1, severity: 1 }` | Status/severity filters and dashboard |
| incidents | `{ assignee: 1, status: 1 }` | "Assigned to me", workload |
| incidents | `{ createdAt: -1 }` | Default "newest" sort |
| incidents | text on `title(10) rootCause(5) resolution(5) service(3) description(1)` | List search, knowledge base, similar incidents |
| comments | `{ incidentId: 1 }` | Comments of one incident |
| activitylogs | `{ incidentId: 1, timestamp: 1 }` | Incident timeline |
| activitylogs | `{ timestamp: -1 }` | Recent activity feed |

The text index weights matter: a word in the title counts ten times as much as the same word in the description, and the root cause and resolution count five times. So knowledge-base results rank incidents whose *cause* matches above ones that only mention the word in passing.

### Derived vs stored fields

- `slaBreached` is a **Mongoose virtual**, never stored. Because it is computed on every read, it can't drift out of date, and no background job is needed.
- `severityRank` **is** stored (set in a `pre('validate')` hook), because MongoDB can't sort by an enum's meaning without either a stored number or an aggregation.

## 5. Data flow diagrams

### Level 0 (context)

```mermaid
flowchart LR
    ENG[Engineer] -- credentials, incident reports,<br/>status changes, comments --> SYS((OpsPilot))
    ADM[Admin] -- assignments, deletions,<br/>role changes --> SYS
    SYS -- dashboards, incident lists,<br/>timelines, KB results --> ENG
    SYS -- same + user list --> ADM
```

### Level 1

```mermaid
flowchart TB
    U[User] -->|email, password| P1[1.0 Authenticate]
    P1 <-->|read/write| D1[(D1 users)]
    P1 -->|JWT| U

    U -->|title, description,<br/>severity, service + JWT| P2[2.0 Manage incidents]
    P2 -->|compute slaDueAt| P2
    P2 <--> D2[(D2 incidents)]
    P2 -->|audit entry| D4[(D4 activitylogs)]

    U -->|status, rootCause,<br/>resolution + JWT| P3[3.0 Lifecycle engine]
    P3 -->|check permission +<br/>transition table| P3
    P3 <--> D2
    P3 -->|audit entry| D4

    U -->|comment + JWT| P4[4.0 Collaborate]
    P4 --> D3[(D3 comments)]
    P4 --> D4

    U -->|query| P5[5.0 Knowledge base search]
    D2 -->|resolved incidents,<br/>text-ranked| P5
    P5 -->|root causes + fixes| U

    U -->|JWT| P6[6.0 Analytics]
    D2 -->|$facet aggregation| P6
    D4 -->|recent entries| P6
    P6 -->|counts, MTTR, SLA %| U
```

## 6. Algorithms and business rules

### 6.1 Incident lifecycle state machine
`server/src/services/stateMachine.js`

```mermaid
stateDiagram-v2
    [*] --> open
    open --> investigating
    investigating --> identified
    identified --> resolved : requires rootCause + resolution
    resolved --> closed
    resolved --> investigating : reopen
    closed --> [*]
```

The transition table is a plain object, `TRANSITIONS[from] = [allowed to-states]`. `canTransition(from, to)` is a lookup, which is O(1). Keeping the rules as data instead of `if` chains means:

- one table is the single source of truth for the API, the tests and the UI (the detail endpoint returns `allowedTransitions` computed from it);
- adding a state is a one-line change, and the unit tests list every allowed and forbidden pair.

**Algorithm: `changeStatus(id, {status: to, rootCause, resolution}, user)`**

1. Load the incident (404 if missing).
2. **Authorise:** admin, or `incident.assignee == user`; otherwise **403**.
3. **Validate the transition:** `canTransition(from, to)`; otherwise **409 INVALID_TRANSITION**, and the message lists the allowed targets.
4. **Side effects by target:**
   - `resolved`: take `rootCause`/`resolution` from the body, falling back to the values already stored (so a reopened-then-re-resolved incident needn't repeat them). Trim both; if either is empty, return **400** with per-field details. Set `resolvedAt = now`. Action = `resolved`.
   - `resolved → investigating`: unset `resolvedAt`. Action = `reopened`.
   - `closed`: set `closedAt = now`.
5. **Write with a concurrency guard:** `findOneAndUpdate({ _id, status: from }, update)`. If someone else changed the status since step 1, the filter matches nothing and the API returns **409 STALE_STATUS** instead of silently overwriting. This is optimistic concurrency control, and it needs no locks.
6. Append an ActivityLog entry `{ action, from, to, actor }`.

### 6.2 SLA deadline
`server/src/services/sla.js`

```
SLA_HOURS = { critical: 1, high: 4, medium: 24, low: 72 }
slaDueAt  = reportedAt + SLA_HOURS[severity] × 3,600,000 ms
```

- Calculated on create.
- On a severity edit it is **recalculated from the original `createdAt`**, not from the edit time. Otherwise downgrading and re-upgrading an incident would reset the SLA clock.

### 6.3 SLA breach detection

The same definition is used in four places, so the list badge, the "breached" filter, the dashboard count and the knowledge base always agree (a Code0 dependency analysis found the fourth; see CODE0_USAGE.md activity 3):

```
breached = (status ∈ {open, investigating, identified} AND now > slaDueAt)
        OR (resolvedAt ≠ null AND resolvedAt > slaDueAt)
```

| Where | Form |
|---|---|
| `Incident` virtual `slaBreached` | JavaScript on each document |
| `buildFilter({breached:true})` | Mongo `$or` with `$expr: { $gt: ['$resolvedAt', '$slaDueAt'] }` |
| Dashboard `$facet.breached` | the same `$match` inside the aggregation |
| `knowledgeBaseService` `shape()` | resolved-only form: `resolvedAt > slaDueAt` (KB entries are always resolved) |

The dashboard's SLA compliance rate uses the inverse (`resolvedAt <= slaDueAt`, `dashboardService.js` line 52).

**Constraint for future SLA changes:** `slaDueAt` is stored when an incident is created, so changing how deadlines are computed doesn't affect incidents that already exist. A migration would have to recompute them.

### 6.4 Dashboard aggregation
`server/src/services/dashboardService.js`

A single `Incident.aggregate([{ $facet: {...} }])` runs eight sub-pipelines in one database round trip:

| Facet | Pipeline | Output |
|---|---|---|
| `byStatus` | `$group by status` | counts per status |
| `bySeverity` | `$group by severity` | counts per severity |
| `activeBySeverity` | `$match active` → `$group` | live load per severity |
| `breached` | `$match breach rule` → `$group` with `$cond` | all-time and currently-active breaches |
| `mttr` | `$match resolvedAt≠null` → `$group $avg(resolvedAt − createdAt)` | mean time to resolve, resolved count, within-SLA count |
| `mine` | `$match assignee=me, active` → `$count` | "assigned to me" |
| `workload` | `$match active, assigned` → `$group by assignee` → `$lookup users` → `$sort` | active incidents per engineer |
| `total` | `$count` | all incidents |

Post-processing fills missing keys with 0 (so an empty DB returns zeros, not missing fields). It also derives `slaComplianceRate = round(withinSla / resolvedCount × 100)` and `mttrMinutes = round(avgMs / 60000)`.

**MTTR definition:** the mean of `resolvedAt − createdAt` over every incident that has a `resolvedAt`. Reopened incidents have `resolvedAt` cleared, so they leave the average until they are resolved again.

### 6.5 Search, filter, sort, pagination
`incidentService.buildFilter` + `list`

1. Joi converts and validates the query (`page`, `limit ≤ 100`, comma lists checked against enums, `assignee` ∈ {`me`, `unassigned`, ObjectId}).
2. Build a Mongo filter: `$in` for comma lists, `assignee: null` for unassigned, `$text: {$search}` for search, the breach `$or` for `breached=true`.
3. Sort map: `newest`, `oldest`, `severity` (`severityRank` asc, then newest), `sla` (`slaDueAt` asc, most urgent first), `updated`.
4. Run `find().sort().skip((page−1)×limit).limit(limit).populate()` and `countDocuments(filter)` **in parallel** with `Promise.all`.
5. Return `meta = { page, limit, total, totalPages = max(1, ceil(total/limit)) }`.

Offset pagination is fine at this scale. Past roughly 100k incidents, cursor pagination on `(createdAt, _id)` would replace `skip`.

### 6.6 Knowledge base and similar incidents
`server/src/services/knowledgeBaseService.js`

- **KB search:** `status ∈ {resolved, closed}` plus `$text`, projected with `{ score: { $meta: 'textScore' } }` and sorted by that score. With no query it falls back to newest-resolved first.
- **Similar incidents (on the report form):** the client debounces the draft title and description (500 ms) and calls `/knowledge-base/similar?text=…`, which runs the same text search with `limit 5`. There's no ML: the weighted text index ranks results by matching terms (after stemming and stop-word removal), with the title weighted highest.
- Every KB entry is guaranteed to have a root cause and a resolution, because the lifecycle rule in 6.1 refuses to resolve without them. That rule is what keeps the knowledge base populated.

### 6.7 Authentication flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant API as Express
    participant DB as MongoDB
    B->>API: POST /auth/login {email, password}
    API->>DB: findOne({email}).select('+passwordHash')
    API->>API: bcrypt.compare(password, hash)
    alt match
      API-->>B: 200 {token: JWT{sub, role, exp}, user}
      B->>B: localStorage.setItem(token)
    else no user or mismatch
      API-->>B: 401 "Invalid email or password"
    end
    B->>API: any request + Authorization: Bearer JWT
    API->>API: jwt.verify (signature + expiry)
    API->>DB: User.findById(sub)
    API->>API: req.user = user, then route continues
```

Design points:

- Passwords are hashed with bcrypt at cost 10. `passwordHash` has `select: false` and is also removed in `toJSON`, so it can't leak through a response by accident.
- The user is **re-read on every request**. A role change or deleted account takes effect immediately instead of waiting for the token to expire. The cost is one indexed `_id` lookup per request.
- Login doesn't reveal whether an email exists (same 401 for both cases).
- On any 401 the client clears the token and fires an `opspilot:logout` event; `AuthContext` listens and returns the user to the login page.

### 6.8 Validation pipeline
`server/src/middleware/validate.js`

For each of `params`, `query`, `body`: `schema.validate(value, { abortEarly: false, stripUnknown: true, convert: true })`.

- `abortEarly: false` collects **all** errors, so a form can highlight every bad field at once.
- `stripUnknown` drops fields the client isn't allowed to set (`status` on create, `role` on register): mass-assignment protection.
- `convert` turns `"2"` into `2` and `"true"` into `true` for query strings.
- Express 5 makes `req.query` a getter, so validated query values are stored on `req.validatedQuery`.

### 6.9 Error handling

All errors flow to one handler, which maps:

| Source | Becomes |
|---|---|
| `ApiError` thrown by services or middleware | its own status/code |
| Mongoose `CastError` (bad ObjectId) | 400 `BAD_REQUEST` |
| Mongoose `ValidationError` | 400 `VALIDATION_ERROR` with field details |
| Mongo duplicate key `11000` | 409 `DUPLICATE` |
| JSON parse failure | 400 `BAD_REQUEST` |
| Anything else | 500 `INTERNAL_ERROR` (logged; no stack trace sent) |

### 6.10 Cascade delete

Deleting an incident also deletes its comments and activity logs inside a **MongoDB transaction** (`session.withTransaction`), so a crash can't leave orphaned comments. On a standalone MongoDB without a replica set, transactions aren't available; the service detects that error and falls back to sequential deletes. Atlas and the test harness both run replica sets, so the transactional path is the one that gets tested.

### 6.11 Role management safety

`userService.changeRole` refuses an admin demoting themselves (`SELF_DEMOTION`) and any demotion that would leave zero admins (`LAST_ADMIN`). Otherwise the system could end up with nobody able to manage it.

## 7. Frontend ↔ backend connections

| Page | Calls | Notes |
|---|---|---|
| Login / Register | `POST /auth/login`, `POST /auth/register` | Client-side validation first; server field errors mapped onto inputs |
| App start | `GET /auth/me` | Restores the session from the stored token |
| Dashboard | `GET /dashboard/stats` | Each card links to a pre-filtered incident list |
| Incidents | `GET /incidents?…`, `GET /users/directory` | Filters live in the URL; search debounced 350 ms |
| Report | `POST /incidents`, `GET /knowledge-base/similar` | Similar suggestions debounced 500 ms |
| Incident detail | `GET /incidents/:id`, `/comments`, `/activity`; `PATCH …/status`, `…/assign`, `PATCH /:id`; `DELETE /:id`; `POST …/comments` | Buttons come from `permissions.allowedTransitions`; a 409 reloads the latest state |
| Knowledge base | `GET /knowledge-base?q=&page=` | |
| Users (admin) | `GET /users`, `PATCH /users/:id/role` | Own role selector disabled |

The axios instance (`client/src/api/client.js`) adds the bearer token to every request. It also converts every failure into `{ status, code, message, details }`, including a friendly message when the server is unreachable (for example, a sleeping free-tier host).

### Environment and configuration

| Variable | Where | Default | Purpose |
|---|---|---|---|
| `PORT` | server | 5000 | API port |
| `NODE_ENV` | server | development | `production` refuses to start without a real `JWT_SECRET` |
| `MONGODB_URI` | server | `mongodb://127.0.0.1:27017/opspilot` | Database |
| `JWT_SECRET` | server | dev-only value | HMAC key for tokens |
| `JWT_EXPIRES_IN` | server | `1d` | Token lifetime |
| `CLIENT_URL` | server | `http://localhost:5173` | CORS allow-list (comma-separated) |
| `VITE_API_URL` | client | `http://localhost:5000/api` | API base URL baked into the build |

## 8. Security summary

- bcrypt password hashing; hashes never returned.
- JWT with expiry; user re-validated per request.
- Role and ownership checks in the **service layer and routes**, never only in the UI.
- Joi `stripUnknown` blocks mass assignment (`role`, `status`, `createdBy`). **Don't remove it:** without it, `PATCH /incidents/:id` would let anyone with edit rights change `status` and skip the assignee check and the state machine (confirmed in a Code0 security review, see CODE0_USAGE.md activity 4).
- `helmet` security headers; CORS restricted to the configured client origin; JSON body limit 100 kB.
- Generic 500 messages; internals logged server-side only.
- Production start fails fast if `JWT_SECRET` is left at the default.

**Not done (listed in known limitations):** httpOnly-cookie tokens, login rate limiting, refresh tokens.

## 9. Key design decisions

| Decision | Alternative | Reason |
|---|---|---|
| State machine as a data table | `if/else` per status | One source of truth, trivially testable, UI reuses it |
| Server returns `permissions` with the incident | UI re-implements the rules | UI can never offer an action the API refuses |
| `slaBreached` as a virtual | Cron job flipping a stored flag | Always correct, no scheduler to run or monitor |
| Conditional update on old status | Read-modify-write | Prevents lost updates when two engineers act at once |
| Single `$facet` aggregation | Eight separate count queries | One round trip, consistent snapshot |
| KB = resolved incidents | Separate runbooks collection | No duplicate data; the resolve rule keeps it filled |
| Text index with weights | Regex search | Indexed, relevance-ranked, stemming |
| Filters in URL | Component state | Shareable views, dashboard deep-links, back button works |
| ActivityLog append-only, separate collection | Array on incident | Unbounded growth, cheap global feed, audit integrity |

## 10. How to run

See the README for full steps. In short:

```bash
# API
cd server && cp ../.env.example .env   # keep only the server block
npm install && npm run seed && npm run dev
# Client
cd client && npm install && npm run dev
# Tests
cd server && npm test
```
