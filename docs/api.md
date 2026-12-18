# API reference

Base URL: `http://localhost:5000/api` (local). All bodies are JSON.

## Conventions

**Authentication:** every route except `POST /auth/register`, `POST /auth/login` and `GET /health` needs `Authorization: Bearer <token>`. Tokens are JWTs signed with HS256 and carry `sub` (user id) and `role`. They expire after `JWT_EXPIRES_IN` (default `1d`).

**Success shape**

```json
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 } }
```

`meta` is present only on paginated lists.

**Error shape** (produced only by `middleware/errorHandler.js`)

```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Validation failed", "details": [{ "field": "severity", "message": "severity must be one of [critical, high, medium, low]" }] } }
```

| Status | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Joi validation failed, or resolving without root cause/resolution |
| 400 | `BAD_REQUEST` | Malformed JSON, invalid ObjectId, unknown assignee |
| 401 | `UNAUTHORIZED` | No/invalid/expired token, wrong credentials |
| 403 | `FORBIDDEN` | Authenticated but the role or ownership rule forbids it |
| 404 | `NOT_FOUND` | Unknown incident/user or route |
| 409 | `INVALID_TRANSITION` | The state machine forbids `from -> to` |
| 409 | `STALE_STATUS` | Someone else changed the status between read and write |
| 409 | `INCIDENT_CLOSED` | Editing or reassigning a closed incident |
| 409 | `EMAIL_TAKEN` / `DUPLICATE` | Unique email already registered |
| 409 | `SELF_DEMOTION` / `LAST_ADMIN` | Role change would remove the last/own admin role |
| 500 | `INTERNAL_ERROR` | Anything unexpected (details are logged, not returned) |

## Endpoints

| Method | Route | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | none | Liveness check |
| POST | `/auth/register` | none | Create an engineer account, returns token |
| POST | `/auth/login` | none | Returns token + user |
| GET | `/auth/me` | any | Current user |
| GET | `/incidents` | any | List with search, filters, sort, pagination |
| POST | `/incidents` | any | Report an incident |
| GET | `/incidents/:id` | any | Incident + the caller's permissions |
| PATCH | `/incidents/:id` | admin, reporter or assignee | Edit title/description/service/severity |
| DELETE | `/incidents/:id` | admin | Delete incident + its comments + its activity |
| PATCH | `/incidents/:id/assign` | admin | Assign or unassign |
| PATCH | `/incidents/:id/status` | admin or assignee | Lifecycle transition |
| GET | `/incidents/:id/comments` | any | Comments, oldest first |
| POST | `/incidents/:id/comments` | any | Add a comment |
| GET | `/incidents/:id/activity` | any | Audit timeline, oldest first |
| GET | `/dashboard/stats` | any | All dashboard numbers in one call |
| GET | `/knowledge-base` | any | Search resolved/closed incidents |
| GET | `/knowledge-base/similar?text=` | any | Top 5 resolved incidents similar to a draft |
| GET | `/users/directory` | any | `{_id, name, role}` for pickers and filters |
| GET | `/users` | admin | Full user list |
| PATCH | `/users/:id/role` | admin | Change role |

---

### POST /auth/register

```json
// request
{ "name": "Asha Patil", "email": "asha@example.com", "password": "Password@123" }
// 201
{ "success": true, "data": { "token": "eyJhbGciOi...", "user": { "_id": "...", "name": "Asha Patil", "email": "asha@example.com", "role": "engineer", "createdAt": "...", "updatedAt": "..." } } }
```

Rules: name 2–80 chars, valid email (stored lowercase), password 8–128 chars. Any `role` field sent by the client is stripped: self-registration always creates an engineer.

### POST /auth/login

```json
{ "email": "admin@opspilot.dev", "password": "Admin@1234" }
```

`200` with `{ token, user }`. Unknown email and wrong password both return `401 "Invalid email or password"`, so the API does not reveal which emails exist.

### GET /incidents

| Query | Values | Default |
|---|---|---|
| `search` | free text, uses the MongoDB text index | — |
| `status` | comma list of `open,investigating,identified,resolved,closed` | all |
| `severity` | comma list of `critical,high,medium,low` | all |
| `service` | exact service name | — |
| `assignee` | `me`, `unassigned` or a user id | — |
| `breached` | `true` | — |
| `sort` | `newest`, `oldest`, `severity`, `sla`, `updated` | `newest` |
| `page` | ≥ 1 | 1 |
| `limit` | 1–100 | 10 |

```
GET /api/incidents?status=open,investigating,identified&severity=critical&sort=sla&page=1&limit=10
```

```json
{
  "success": true,
  "data": [ { "_id": "...", "title": "Elevated 5xx on payments webhook endpoint", "severity": "critical", "status": "investigating",
              "service": "payments", "assignee": { "_id": "...", "name": "Priya Sharma", "email": "...", "role": "engineer" },
              "slaDueAt": "...", "slaBreached": true, "createdAt": "..." } ],
  "meta": { "page": 1, "limit": 10, "total": 1, "totalPages": 1 }
}
```

### POST /incidents

```json
{ "title": "Checkout API returning 502s", "description": "30% of checkout requests fail since 14:05", "severity": "critical", "service": "checkout-api" }
```

`201` with `{ incident, permissions }`. The server sets `status: "open"`, `createdBy`, and `slaDueAt = now + SLA(severity)`. It ignores any client-sent `status` or `createdBy`.

### GET /incidents/:id

Real response for an engineer viewing an incident that is not theirs:

```json
{
  "success": true,
  "data": {
    "incident": {
      "_id": "6b24e6a04ce777dbf509eae4",
      "title": "Search results missing newly added products",
      "severity": "medium", "status": "open", "service": "search", "assignee": null,
      "createdBy": { "_id": "...", "name": "Rahul Verma", "email": "rahul@opspilot.dev", "role": "engineer" },
      "slaDueAt": "2026-12-19T07:14:08.852Z", "resolvedAt": null, "rootCause": "", "resolution": "",
      "severityRank": 3, "slaBreached": false, "createdAt": "2026-12-18T07:14:08.852Z"
    },
    "permissions": { "canEdit": false, "canAssign": false, "canDelete": false, "canChangeStatus": false, "allowedTransitions": [] }
  }
}
```

### PATCH /incidents/:id

Any subset of `title`, `description`, `severity`, `service` (at least one). If `severity` changes, `slaDueAt` is recalculated from the original `createdAt` and a `severity_changed` activity is logged.

### PATCH /incidents/:id/assign

```json
{ "assigneeId": "6b24e3ad6178c0ee580aa231" }   // or null to unassign
```

### PATCH /incidents/:id/status

```json
{ "status": "investigating" }
{ "status": "resolved", "rootCause": "Stale replication slot blocked WAL cleanup", "resolution": "Dropped slot, added monitoring" }
```

Real `403` (engineer not assigned):

```json
{"success":false,"error":{"code":"FORBIDDEN","message":"Only an admin or the assigned engineer can change the status of this incident"}}
```

`409` for a forbidden transition:

```json
{"success":false,"error":{"code":"INVALID_TRANSITION","message":"Cannot move an incident from \"open\" to \"resolved\". Allowed: investigating"}}
```

`400` when resolving without the knowledge-base fields:

```json
{"success":false,"error":{"code":"VALIDATION_ERROR","message":"Root cause and resolution are required to resolve an incident",
 "details":[{"field":"rootCause","message":"rootCause is required to resolve an incident"},{"field":"resolution","message":"resolution is required to resolve an incident"}]}}
```

### Comments and activity

```json
// POST /incidents/:id/comments
{ "body": "Errors correlate with requests over 1MB" }
// GET /incidents/:id/activity -> 200
[ { "_id": "...", "action": "created", "from": null, "to": { "severity": "high" }, "actor": { "name": "Sneha Kulkarni", "role": "engineer" }, "timestamp": "..." },
  { "_id": "...", "action": "assigned", "from": null, "to": { "id": "...", "name": "Rahul Verma" }, "actor": { "name": "Aarav Admin", "role": "admin" }, "timestamp": "..." },
  { "_id": "...", "action": "status_changed", "from": "open", "to": "investigating", "actor": { "name": "Rahul Verma" }, "timestamp": "..." } ]
```

### GET /dashboard/stats

Real response from the seeded database (`recentActivity` trimmed):

```json
{
  "totals": { "all": 10, "open": 2, "investigating": 2, "active": 5, "criticalActive": 1,
              "slaBreachedActive": 1, "slaBreachedTotal": 2, "assignedToMe": 0 },
  "byStatus": { "open": 2, "investigating": 2, "identified": 1, "resolved": 3, "closed": 2 },
  "bySeverity": { "critical": 2, "high": 4, "medium": 2, "low": 2 },
  "activeBySeverity": { "critical": 1, "high": 2, "medium": 1, "low": 1 },
  "mttrMinutes": 510, "resolvedCount": 5, "slaComplianceRate": 80,
  "workload": [ { "userId": "...", "name": "Sneha Kulkarni", "count": 2 } ],
  "recentActivity": [ ]
}
```

### GET /knowledge-base

`q` (text), `service`, `page`, `limit` (≤ 50). Returns resolved/closed incidents ranked by text relevance (or newest first with no `q`), each with `rootCause`, `resolution`, `timeToResolveMinutes` and `slaBreached`.

### PATCH /users/:id/role

```json
{ "role": "admin" }
```

`409 SELF_DEMOTION` if an admin demotes themselves; `409 LAST_ADMIN` if it would leave zero admins.
