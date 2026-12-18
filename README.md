# OpsPilot – Intelligent Incident Management Platform

**A Full-Stack Incident Management and Reliability Platform built using the MERN Stack.**

OpsPilot is a web-based incident management platform designed to help engineering teams report, investigate, assign, track and resolve technical incidents through a centralised workspace.

The platform provides structured incident lifecycle management, role-based access control, SLA monitoring, audit logging, resolution tracking and analytics to improve incident visibility and operational efficiency.

> **Project Status:** Core features complete · 58 automated API tests passing

### Demo accounts (after `npm run seed`)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@opspilot.dev` | `Admin@1234` |
| Engineer | `priya@opspilot.dev` | `Engineer@123` |
| Engineer | `rahul@opspilot.dev` | `Engineer@123` |
| Engineer | `sneha@opspilot.dev` | `Engineer@123` |

The login page also has "Use Admin" and "Use Engineer" buttons.

---

## 1. Project Overview

In software engineering environments, application failures, service disruptions and unexpected errors require a structured approach to investigation and resolution.

Without a centralised incident management system, engineering teams may struggle with incident prioritisation, task ownership, investigation tracking and resolution documentation.

OpsPilot addresses these challenges by providing a unified platform where administrators and engineers can collaborate throughout the incident lifecycle.

### Key Objectives

- Centralise technical incident reporting and management.
- Establish a structured incident lifecycle.
- Monitor incident resolution against predefined SLA targets.
- Implement secure role-based access control.
- Maintain an auditable record of incident activities.
- Build a searchable knowledge base of previously resolved incidents.
- Provide operational insights through analytics and dashboards.

---

## 2. Features and Functionality

### Authentication and User Management
- Secure user registration and login.
- JWT-based authentication.
- Password hashing using bcrypt.
- Role-based access control.
- Admin and Engineer roles.
- Protected frontend routes and backend APIs.

### Incident Management
- Create and report technical incidents.
- Define incident severity and affected services.
- Assign incidents to engineers.
- Update incident information.
- Search, filter, sort and paginate incidents.
- View detailed incident information.
- Delete incidents with administrative permissions.

### Incident Lifecycle Management

OpsPilot implements a controlled incident state machine.

**Supported workflow:**

`Open → Investigating → Identified → Resolved → Closed`

Resolved incidents can also be reopened and moved back to Investigating.

Invalid state transitions are rejected by the backend.

### SLA Monitoring

Incidents are assigned resolution targets according to their severity.

| Severity | SLA Target |
|---|---:|
| Critical | 1 hour |
| High | 4 hours |
| Medium | 24 hours |
| Low | 72 hours |

- Automatic SLA deadline calculation.
- SLA breach detection.
- Overdue incident indicators.
- Resolution time tracking.

### Investigation Workspace
- Incident-specific comments.
- Investigation notes.
- Root cause documentation.
- Resolution details.
- Complete incident activity timeline.

### Audit Logging
- Track incident creation.
- Record assignment changes.
- Track status and severity changes.
- Record incident resolution.
- Maintain actor and timestamp information.

### Knowledge Base
- Search previously resolved incidents.
- View documented root causes.
- Access resolution procedures.
- Reuse knowledge from historical incidents.
- Similar past incidents suggested while reporting a new one (weighted MongoDB text index, no ML).

### Dashboard and Analytics
- Total open incidents.
- Investigating incidents.
- Critical unresolved incidents.
- SLA-breached incidents.
- Average resolution time (MTTR).
- Incident distribution by severity and status.
- Recent incident activity.

---

## 3. User Roles and Permissions

OpsPilot supports two user roles.

| Functionality | Admin | Engineer |
|---|:---:|:---:|
| View dashboard | ✓ | ✓ |
| Report incidents | ✓ | ✓ |
| View incidents | ✓ | ✓ |
| Assign incidents | ✓ | — |
| Change incident status | ✓ | Assigned incidents only |
| Add comments | ✓ | ✓ |
| View activity timeline | ✓ | ✓ |
| Delete incidents | ✓ | — |
| Manage users and roles | ✓ | — |
| Access knowledge base | ✓ | ✓ |

All permissions are enforced on the backend rather than relying exclusively on frontend restrictions.

---

## 4. Technology Stack

| Category | Technology |
|---|---|
| Frontend | React.js |
| Styling | Tailwind CSS |
| Backend | Node.js |
| API Framework | Express.js |
| Database | MongoDB |
| ODM | Mongoose |
| Authentication | JSON Web Tokens (JWT) |
| Password Security | bcrypt (via `bcryptjs`, the pure-JS implementation; same algorithm and hash format) |
| API Validation | Joi |
| Testing | Jest, Supertest |
| Database Testing | MongoDB Memory Server |
| Version Control | Git and GitHub |
| AI Development Assistant | Code0 VS Code Extension |

---

## 5. Application Architecture

OpsPilot follows a layered client-server architecture.

### High-Level Architecture

```text
             USER
               |
               v
       REACT FRONTEND
               |
               v
          REST APIs
               |
               v
       EXPRESS SERVER
               |
       +-------+-------+
       |       |       |
       v       v       v
    ROUTES  MIDDLEWARE
               |
               v
          CONTROLLERS
               |
               v
           SERVICES
               |
               v
            MODELS
               |
               v
           MONGODB
```

### Backend Architecture

The backend follows a layered structure:

- **Routes:** Define API endpoints and HTTP methods.
- **Middleware:** Handle authentication, authorisation and request validation.
- **Controllers:** Handle incoming requests and outgoing responses.
- **Services:** Implement business logic, including incident lifecycle and SLA rules.
- **Models:** Define MongoDB schemas and database interactions.
- **Error Handler:** Centralise application errors and standardise API responses.

### Database Collections

| Collection | Purpose |
|---|---|
| Users | Stores user profiles, credentials and roles |
| Incidents | Stores incident details, severity, status, assignments and SLA information |
| Comments | Stores incident-related discussions |
| ActivityLogs | Stores an auditable history of incident operations |

---

## 6. Installation and Setup

### Prerequisites

Ensure the following are installed:

- Node.js (LTS version recommended)
- npm
- MongoDB or MongoDB Atlas account
- Git
- Visual Studio Code

### Step 1: Clone the Repository

```bash
git clone https://github.com/aryannehe/OpsPilot.git

cd OpsPilot
```

### Step 2: Configure the Backend

```bash
cd server

npm install
```

Create a `.env` file inside the server directory (or copy `server/.env.example`).

```env
PORT=5000
NODE_ENV=development

MONGODB_URI=your_mongodb_connection_string

JWT_SECRET=your_secure_jwt_secret
JWT_EXPIRES_IN=1d

CLIENT_URL=http://localhost:5173
```

### Step 3: Configure the Frontend

```bash
cd ../client

npm install
```

Create a `.env` file inside the client directory.

```env
VITE_API_URL=http://localhost:5000/api
```

### Step 4: Seed demo data and start the Backend

From the server directory:

```bash
npm run seed   # wipes OpsPilot collections and loads demo users + incidents
npm run dev
```

### Step 5: Start the Frontend

From the client directory:

```bash
npm run dev
```

The application should now be accessible at:

`http://localhost:5173`

The backend API should run at:

`http://localhost:5000`

---

## 7. Running Tests

OpsPilot uses Jest and Supertest for backend API testing, with MongoDB Memory Server for isolated database testing.

Run the tests from the server directory:

```bash
npm test
```

Current result: **5 suites, 58 tests, all passing.** No local MongoDB is needed: each suite starts an in-memory replica set.

The test suite covers:

- Authentication success and failure.
- JWT authentication and protected routes.
- Role-based access restrictions.
- Incident creation and retrieval.
- Invalid incident status transitions.
- Resolution validation.
- Pagination.
- Dashboard statistics.
- SLA calculations.
- Activity log generation.

---

## 8. Screenshots and Demonstration

Captured from the running application with the seeded demo data.

### Dashboard
Live counts, SLA breaches, MTTR, SLA compliance, severity/status breakdown, recent activity and engineer workload. Every card links to a pre-filtered incident list.

![Dashboard](screenshots/02-dashboard.jpg)

### Incident list
Full-text search, status/severity/assignee filters, sorting, pagination and red **Overdue** badges for SLA breaches.

![Incident list](screenshots/03-incident-list.jpg)

### Incident detail (admin)
Only the valid next status is offered (here: *Mark cause identified*). Assignment, edit, delete, comments and the full audit timeline are on the same page.

![Incident detail as admin](screenshots/04-incident-detail-admin.jpg)

### Incident detail (engineer who is not the assignee)
Role-based access: no status buttons, no edit, no delete, and no Users menu. The API enforces the same rules and returns 403.

![Incident detail as engineer](screenshots/05-incident-detail-engineer-rbac.jpg)

### Report incident with similar past incidents
While you type, resolved incidents that match the text are suggested, along with their fixes.

![Report incident](screenshots/06-report-similar-incidents.jpg)

### Knowledge base
Root cause and resolution of every resolved incident, ranked by text relevance.

![Knowledge base](screenshots/07-knowledge-base.jpg)

### User management (admin) and login

| Users | Login |
|---|---|
| ![Users](screenshots/08-users-admin.jpg) | ![Login](screenshots/01-login.jpg) |

### Demonstration

The application is demonstrated running locally (see sections 6 and 7). The demo follows one incident from report → assign → investigate → identify → resolve (with root cause) → knowledge base, then shows the dashboard numbers changing, and finally logs in as an engineer to show the role restrictions.

The repository also has deployment configuration (`render.yaml` for the API, `client/vercel.json` for the SPA), but the submitted version is run locally.

---

## 9. AI Development Experience – Code0

Code0, a Visual Studio Code extension developed by Frigga, is used as an AI-assisted development tool during the development of OpsPilot.

The objective is to use AI assistance to improve development efficiency while independently validating the generated code, implementation decisions and application behaviour.

### Documented Development Activities

| No. | Task | Code0 feature used | What I verified independently | Outcome |
|---|---|---|---|---|
| 1 | Check the layered module structure | **Graph → Modules**: 18 modules, 32 edges; `routes→controllers→services→models`, no controller→models edge | Listed every `require` per folder; matched the graph edge for edge | Layering confirmed. Code0 surfaced `middleware→models` (auth loads the user per request), which is intentional and was kept |
| 2 | Trace the incident request flow | **Functions**: detected Express, 13 features, 10 routes; routes go through `auth`, `requireRole`, `validate`, Joi validators, controllers | `incidentRoutes.js` imports match the trace exactly; service-level guards checked with `tests/lifecycle.test.js` | Route guards confirmed. Found that the trace stops at controllers, so business rules still need tests (they have them) |
| 3 | Dependency analysis before changing SLA logic | **Chat**: 3 call sites of `computeSlaDueAt` (`incidentService.js:120`, `:145`, `seed.js:133`); breach rule in **4** places; stored `slaDueAt` won't recalculate on a signature change | `grep` plus reading every cited line: all correct | Code0 found 4 breach implementations where the docs listed 3; docs corrected and the migration constraint recorded |
| 4 | Debug "can an engineer change someone else's incident?" | **Chat** (Security Reviewer sub-agent): enforced by `canChangeStatus` in `incidentService.changeStatus`; no bypass, because `PATCH /:id` strips the unknown `status` field and create forces `open` | `incidentService.js:31,190`, `validate.js:13` (`stripUnknown`), `lifecycle.test.js:45` (403 test) | Confirmed, no change needed; `stripUnknown` documented as a guard that must not be removed |
| 5 | Review the fix for untested paths | **Git Tree**: commit `5b2a08f`, 1 file, +28/−0, tests only | `npm test`: 58/58 passing (was 55) | Concurrency race and role changes now covered; `LAST_ADMIN` accepted as unreachable defensive code |

Screenshots: `screenshots/code0/`. Full write-up: `docs/CODE0_USAGE.md`.

Code0 (`frigga.code0`, v2.3.5) is installed, and the repo recommends it via `.vscode/extensions.json`. Each activity is mapped to a Code0 feature (Graph, Functions tracing, Tasks, Chat) and to the exact files and tests to verify its answer against.

Detailed prompts, Code0 suggestions, independently verified changes and outcomes are documented in:

`docs/CODE0_USAGE.md`

---

## 10. Project Documentation

Additional technical documentation is maintained in the `docs/` directory.

| Document | Description |
|---|---|
| `PROJECT_DOCUMENTATION.md` | Complete reference: use case, DFD, ER diagram, algorithms, connections, design decisions |
| `DEVELOPMENT_LOG.md` | Step-by-step build log mapped to commits |
| `architecture.md` | Application architecture and request flow |
| `api.md` | API endpoints, sample requests and responses |
| `testing.md` | Automated and manual testing procedures |
| `CODE0_USAGE.md` | Documented AI-assisted development activities |

---

## 11. Known Limitations

The initial version focuses on core incident management functionality.

Potential limitations include:

- No real-time incident updates.
- No email or third-party notification integrations.
- No automated Kubernetes monitoring.
- No automatic incident remediation.
- Deployment on free-tier hosting may introduce cold starts.
- SLA monitoring is evaluated when application data is accessed; no scheduled notification service is included.

These limitations may be addressed in future versions.

---

## 12. Future Enhancements

Potential future improvements include:

- Automated alert ingestion through webhooks.
- Advanced incident trend analysis.
- Real-time dashboard updates.
- Third-party monitoring integrations.
- Automated incident response workflows.

---

## 13. Repository Structure

```text
opspilot/
│
├── client/
│   └── React frontend
│
├── server/
│   ├── src/
│   │   ├── config/        env + db connection
│   │   ├── constants/     roles, severities, statuses, SLA hours
│   │   ├── controllers/   HTTP in/out only
│   │   ├── middleware/    auth, requireRole, validate, errorHandler, notFound
│   │   ├── models/        User, Incident, Comment, ActivityLog
│   │   ├── routes/
│   │   ├── services/      business rules, state machine, SLA, dashboard, KB
│   │   ├── validators/    Joi schemas
│   │   ├── seed/          demo data
│   │   └── utils/
│   └── tests/
│
├── docs/
│   ├── PROJECT_DOCUMENTATION.md
│   ├── DEVELOPMENT_LOG.md
│   ├── architecture.md
│   ├── api.md
│   ├── testing.md
│   └── CODE0_USAGE.md
│
├── screenshots/
│
├── render.yaml        Render blueprint for the API
├── .gitignore
├── .env.example
└── README.md
```

---

## 14. Author

**Aryan Nehe**

BE Computer Engineering

P.E.S. Modern College of Engineering, Pune

- **GitHub:** https://github.com/aryannehe
- **LinkedIn:** https://www.linkedin.com/in/aryan-nehe-4a2551320/
- **Email:** aryannnehe@gmail.com

---

## 15. License

This project is developed for educational and technical evaluation purposes.

---

**OpsPilot – Bringing structure, visibility and accountability to incident management.**
