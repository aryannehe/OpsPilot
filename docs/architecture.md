# Architecture

OpsPilot is a MERN application: a React SPA talks to an Express REST API over JSON, and the API persists to MongoDB through Mongoose.

## System context

```mermaid
flowchart LR
    U[Admin / Engineer<br/>browser] -->|HTTPS| FE[React SPA<br/>Vite + Tailwind]
    FE -->|REST JSON + Bearer JWT| API[Express API<br/>Node.js]
    API -->|Mongoose ODM| DB[(MongoDB<br/>users, incidents,<br/>comments, activitylogs)]
```

## Backend layers

```mermaid
flowchart TB
    R[routes/*Routes.js<br/>URL + HTTP verb] --> M[middleware<br/>auth · requireRole · validate]
    M --> C[controllers<br/>HTTP in/out only]
    C --> S[services<br/>business rules]
    S --> SM[stateMachine.js<br/>transition table]
    S --> SLA[sla.js<br/>deadline maths]
    S --> AL[activityService<br/>audit trail]
    S --> MD[models<br/>Mongoose schemas]
    MD --> DB[(MongoDB)]
    C -. throws ApiError .-> EH[errorHandler<br/>one error shape]
    S -. throws ApiError .-> EH
```

| Layer | Folder | Responsibility | Knows about HTTP? |
|---|---|---|---|
| Routes | `server/src/routes` | Map URL + verb to a middleware chain and controller | Yes |
| Middleware | `server/src/middleware` | Authentication, role guard, Joi validation, 404, errors | Yes |
| Controllers | `server/src/controllers` | Read `req`, call one service function, send `{ success, data }` | Yes |
| Services | `server/src/services` | All business rules: permissions, state machine, SLA, audit | No |
| Models | `server/src/models` | Schemas, indexes, virtuals, hooks | No |

Services never touch `req`/`res`, so the same rules are exercised by the API, the seed script and the tests.

## Request flow: change incident status

```mermaid
sequenceDiagram
    autonumber
    participant UI as React (IncidentDetail)
    participant RT as incidentRoutes
    participant AU as auth middleware
    participant VA as validate(Joi)
    participant CT as incidentController
    participant SV as incidentService
    participant SM as stateMachine
    participant DB as MongoDB
    UI->>RT: PATCH /api/incidents/:id/status {status, rootCause?, resolution?}
    RT->>AU: verify Bearer JWT
    AU->>DB: User.findById(sub)
    AU-->>RT: req.user
    RT->>VA: params.id is ObjectId, status in enum
    VA->>CT: changeStatus
    CT->>SV: changeStatus(id, body, user)
    SV->>DB: Incident.findById
    SV->>SV: canChangeStatus(user, incident)? else 403
    SV->>SM: canTransition(from, to)? else 409 INVALID_TRANSITION
    SV->>SV: to=resolved needs rootCause+resolution, else 400
    SV->>DB: findOneAndUpdate({_id, status: from}, $set) (null -> 409 STALE_STATUS)
    SV->>DB: ActivityLog.create({action, from, to})
    SV-->>CT: updated incident
    CT-->>UI: 200 {success, data: {incident, permissions}}
    UI->>UI: re-render buttons from permissions.allowedTransitions
```

## Frontend structure

```
client/src
├── api/            axios instance (token + error normalising) and endpoint functions
├── context/        AuthContext: user, login, register, logout, isAdmin
├── hooks/          useAsync (loading/error/data), useDebounce
├── components/     Layout, ProtectedRoute, badges, states, pagination
├── pages/          Dashboard, IncidentList, ReportIncident, IncidentDetail, KnowledgeBase, Users, AuthPage, NotFound
└── utils/          formatting, activity sentences
```

- **Routing:** `react-router-dom`. `ProtectedRoute` redirects to `/login` without a session and to `/` for a non-admin on `/users`.
- **Server state:** fetched per page with `useAsync`; no global store is needed at this size.
- **Filters in the URL:** the incident list reads filters from the query string, so a filtered view can be bookmarked, shared or linked from a dashboard card.
- **The server decides what you can do:** the detail endpoint returns `permissions.allowedTransitions`, and the UI renders only those buttons. The UI cannot offer a transition the API would reject.

## Deployment shape

| Part | Suggested host | Notes |
|---|---|---|
| API | Render web service (`server/`, `npm start`) | Free tier sleeps when idle, so the first request after a pause is slow |
| Client | Vercel or Netlify static site (`client/`, `npm run build`, output `dist`) | `VITE_API_URL` must point at the API; SPA rewrites configured |
| DB | MongoDB Atlas M0 | Atlas is a replica set, so the delete transaction runs as a real transaction |
