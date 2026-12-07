# SDAS · Student Dropout Analysis System

SDAS helps school administrators and counselors decide which students to follow up with. It scores dropout risk from student records, shows how that score changes over time, and keeps a timeline of the support each student receives. Administrators see the school-wide roster. Counselors work with their assigned students.

[Local setup](#local-setup) · [Using the application](#using-the-application) · [Risk scoring](#risk-scoring) · [Architecture and data](#architecture-and-data) · [API reference](#api-reference) · [Configuration](#configuration) · [Tests and deployment](#tests-and-deployment)

## Local setup

Use Node.js **24** ([`.nvmrc`](.nvmrc)), npm, and a running MongoDB instance. CI uses the same Node version and MongoDB 7. Run the following commands from the repository root. The backend and web app each have their own lockfile.

```bash
npm ci --prefix backend
npm ci --prefix web
cp -n backend/.env.example backend/.env
cp -n web/.env.example web/.env
```

Set `JWT_SECRET` in `backend/.env` to a private random value. Confirm that `MONGODB_URI` points to your **disposable development database**. The default is `mongodb://127.0.0.1:27017/sdas`.

**First run with demo data:** The seed command deletes existing users, students, interventions, counters, audit logs, notifications, and risk snapshots in the selected database before generating replacements. Each run produces a different cohort. Skip this command when connecting to a populated database you want to keep.

```bash
npm run seed-db
```

Start the API in one terminal and Vite in a second terminal, both from the repository root.

```bash
# Terminal 1
npm run start-server
```

```bash
# Terminal 2
npm run dev
```

Open [the local sign-in page](http://localhost:5173/login). For the seeded development database, sign in with **admin@sdas.com** and **admin123**. Seeded demo accounts and passwords are public and must never exist in a deployed or shared database, so create production staff accounts separately with private passwords. To try the counselor workflow with a password you choose, open **Counselors**, add a counselor, assign a student, then sign in as that counselor.

The API listens on port 3000 after MongoDB connects. Vite proxies `/api` and `/socket.io` to that port. Use the Vite URL to access the interface.

### What the seed creates

- 180 synthetic students in grades 8–12. Five are assigned to Rahul Sharma, five to Priya Singh, and 170 start unassigned.
- Four staff accounts. `admin@sdas.com` and `superadmin@sdas.com` both have the `admin` role. `rahul@sdas.com` and `priya@sdas.com` have the `counselor` role.
- Six monthly risk snapshots per student (1,080 total). The seed generates historical attendance and GPA values. Later score changes add observations from actual edits.
- Up to 25 example interventions for students scoring at least 50. This selection includes some medium-risk students.

### Docker Compose

From the repository root, run `docker compose up -d` and open [the local sign-in page](http://localhost:5173/login) once Vite is ready. Follow startup and request logs with `docker compose logs -f`. The API is available on port 3000. To use different host ports, export `API_PORT` and `WEB_PORT` before starting Compose, then open `http://localhost` on the selected web port. Compose uses that web port for the API's allowed origin.

To load demo data, wait for the API to start and explicitly run `docker compose exec backend npm run seed`. **This wipes the Compose database before loading demo data.**

Run `docker compose down` to stop the stack and keep its data. To delete the Compose database and dependency volumes, run `docker compose down -v`, then start the stack again.

## Using the application

| Page | What you can do |
| --- | --- |
| `/`, `/login` | Read the project introduction and sign in with a staff account. |
| `/dashboard` | Review roster totals, highest-risk students, recent interventions, and risk by area. Follow a student into their record. |
| `/students` | Search the roster by name, filter and sort results, and open a student profile. |
| `/students/:id` | Review metrics, risk factors, guidance, score history, and intervention timeline. Log an intervention. Admins can also update metrics and change the assigned counselor. |
| `/interventions` | Review logged support and remove entries according to the permissions below. |
| `/analytics` | Filter by area, grade, and economic status. Compare risk bands and averages across cohorts, see the most frequent factors among high-risk students, and simulate an attendance improvement. |
| `/counselors` | Admins can create counselors, compare assigned and high-risk caseloads, and assign students. |

**Permissions.** Admins can read all students and interventions, edit attendance, GPA, and grade, manage assignments, delete any intervention, and query the audit log. Counselors can read students and histories on their current roster, view analytics for that roster, and record support for those students. A counselor's permission to delete an intervention depends on authorship. Both roles have a personal notification inbox with individual and bulk read actions.

**Example workflow.** An admin filters the roster to unassigned high-risk students and assigns one to a counselor. The counselor receives an assignment notification, opens the student's trend, and logs a parent meeting with a follow-up note. Other admins receive an intervention notification. When an admin later updates attendance or GPA, the student's score is recalculated. A change in score adds a history point. A transition into the high band alerts the assigned counselor.

## Risk scoring

The backend applies the following rules to each student. Within a row, use the first matching condition. Distances are in kilometers, attendance is a percentage, and GPA uses a ten-point scale. [Scoring implementation](backend/domain/risk.js)

| Input | Contribution to score |
| --- | --- |
| Attendance | Below 60 adds 35, below 75 adds 20, below 85 adds 10, otherwise 0. |
| GPA | Below 5.0 adds 25, below 6.5 adds 15, below 7.5 adds 5, otherwise 0. |
| Economic status | Low adds 15, mid adds 5, high adds 0. |
| Distance from school | Over 20 adds 10, over 10 adds 6, over 5 adds 3, otherwise 0. |
| Previous failures | Add 4 per failure, up to 10 points total. |
| Parent education | None adds 5, primary adds 3, secondary and graduate add 0. |
| Scholarship | Subtract 5 if the student has a scholarship, with a floor of 0. |

The final score is rounded and capped at 100. **Low** is 0–34, **medium** is 35–64, and **high** is 65–100. For example, attendance of 70%, GPA of 6.0, low economic status, an 8 km commute, one prior failure, and a parent with primary education contribute 20 + 15 + 15 + 3 + 4 + 3 = **60 (medium)** before any scholarship deduction.

The profile's factor labels flag attendance below 75%, GPA below 6.5, low income, a commute over 15 km, and any previous failure. These labels explain selected signals. The displayed `dropoutProbability` is a heuristic percentage derived from the score using `round(100 / (1 + exp(-0.08 × (score - 50))))`. A score of 50 maps to 50%. The repository provides no empirical calibration against observed dropout outcomes.

The attendance simulator adds a chosen number of **percentage points** to every student in the filtered cohort, caps attendance at 100%, and recomputes scores with all other inputs held constant. It returns before/after band counts and mean scores. Running a simulation leaves student records and history intact.

## Architecture and data

The browser runs a React 19 single-page app built with Vite. React Router handles navigation, TanStack Query caches server data, and CSS Modules style components. Chart.js renders the student risk-trend chart, while dashboard and analytics charts use HTML and CSS. The Express 5 API and Socket.IO share one Node HTTP server. Mongoose persists records in MongoDB.

| Location | Responsibility |
| --- | --- |
| [web/src/features](web/src/features) | Pages and forms grouped by workflow, including the attendance simulator and student trend chart. |
| [web/src/api](web/src/api), [auth](web/src/auth), [realtime](web/src/realtime) | HTTP requests, query keys, session state, route protection, and socket-driven cache updates. |
| [web/src/design](web/src/design), [layout](web/src/layout) | Shared components, charts, design tokens, theme toggle, and application shell. |
| [backend/index.js](backend/index.js), [app.js](backend/app.js), [socket.js](backend/socket.js) | Database startup, HTTP middleware and route mounting, and authenticated socket connections. |
| [backend/routes](backend/routes), [validators](backend/validators), [middleware](backend/middleware), [controllers](backend/controllers) | Endpoint definitions, input checks, authorization, and HTTP responses. |
| [backend/services](backend/services), [domain](backend/domain), [models](backend/models) | Roster scoping, business operations, scoring rules, and database schemas. |
| [backend/config](backend/config), [utils](backend/utils) | Environment loading, database connection, logging, response formatting, pagination, and sorting. |
| [backend/seed.js](backend/seed.js) | The seed script generates the demo database. |
| [backend/tests](backend/tests), [CI workflow](.github/workflows/ci.yml) | Backend tests and automated checks. Web tests live beside their implementation. |

**Stored records.** A `User` holds staff identity, role, and a bcrypt password hash. A `Student` holds demographics, academic metrics, counselor and intervention references, and the indexed risk score and band. An `Intervention` records its student, author, type, note, and date. A `RiskSnapshot` records score, band, attendance, GPA, timestamp, and reason (`seed`, `metrics_update`, or `import`). MongoDB references link records internally. Student, user, and intervention workflows use numeric IDs.

A `Notification` belongs to a recipient and tracks read state. An `AuditLog` records actor, action, entity, outcome, and metadata for events such as logins, metric edits, assignment changes, intervention writes, and denied deletions. A `RefreshToken` stores a token hash, family, expiry, and rotation/revocation state. A `Counter` allocates numeric IDs.

**Sessions and live updates.** Login returns a short-lived JWT access token and sets the rotating `sdas_refresh` cookie (`HttpOnly`, `Secure`, path `/api/v1/auth`). The web client holds the access token in memory, shares concurrent refresh requests, and retries an authenticated request once after a 401. Refresh-token reuse outside a 30-second rotation grace period revokes the token family. Logout revokes the family and clears the cookie.

Socket.IO authenticates using the access token. The server targets user, role, and counselor rooms. The client listens for `notification_received`, `intervention_logged`, `student_assigned`, and `student_unassigned` to show alerts and refresh the affected cached lists. Notifications are persisted so recipients can read them after reconnecting.

## API reference

The default base URL is `http://localhost:3000/api/v1`. Send JSON bodies with `Content-Type: application/json`. Protected endpoints require `Authorization: Bearer <accessToken>`. “Roster” below means all students for admins or currently assigned students for counselors.

| Method | Path under `/api/v1` | Access and input |
| --- | --- | --- |
| POST | `/auth/login` | Public. Send `email` and `password`. Returns `data.user` and `data.accessToken` and sets the refresh cookie. |
| POST | `/auth/password` | Signed-in staff. Send `currentPassword` and a different `newPassword` (8+ characters). Revokes existing refresh tokens and returns a fresh session. |
| POST | `/auth/refresh` | Send the refresh cookie to renew the session. |
| POST | `/auth/logout` | Send the refresh cookie to end the session. |
| GET | `/students` | Paginated roster. Supports the filters below. |
| GET | `/students/export` | CSV roster. List and export default to enrolled students. Set `status` to `enrolled`, `dropped_out`, `transferred`, `graduated`, or `all`. |
| POST | `/students/import` | Admin. Send raw `text/csv` (up to 1 MB and 2,000 rows). Defaults to a preview. Set `dryRun=false` to apply. |
| PATCH | `/students/:id/status` | Update a roster student's enrolment. Send `status` and an optional past or current ISO `date`. |
| GET | `/students/:id` | One roster student with score, band, factors, and derived probability. |
| GET | `/students/:id/risk-history` | Roster student's snapshots, oldest first. |
| PATCH | `/students/:id` | Admin. Supply at least one of `attendance` (0–100), `gpa` (0–10), or `grade` (integer 1–12). |
| GET | `/interventions` | Paginated records for the roster. Filter by `studentId`, `createdById`, or `type`. |
| POST | `/interventions` | Send a roster `studentId`, a supported `type`, and a trimmed `note` of 10–2,000 characters. Returns HTTP 201. |
| POST | `/interventions/bulk` | Log the same intervention for a list of roster `studentIds`. Both logging endpoints accept a `followUpDate` (YYYY-MM-DD) from today up to one year ahead. |
| PATCH | `/interventions/:id/follow-up` | Admin, author, or assigned counselor. Send `{ "done": true }` or a new `followUpDate` (YYYY-MM-DD). |
| PATCH | `/interventions/:id/outcome` | Admin, author, or assigned counselor. Send only `outcome` with `improved`, `no_change`, `worse`, or `null` to clear it. |
| GET | `/follow-ups` | Roster work queue with per-list totals; students who are no longer enrolled are left out. Supply browser-local `today` (YYYY-MM-DD). Admins can filter by `counselorId`. Overdue notifications are best-effort when the host sleeps. |
| DELETE | `/interventions/:id` | Admin or original author. Removes the record and its student reference. |
| GET | `/users/staff` | Admin. Lists counselors with `assignedCount`, `highRiskCount`, and a risk-weighted `load` (high 3, medium 2, low 1) over enrolled students. |
| POST | `/users` | Admin. Send `name`, `email`, `password` (8+ characters), and optional `role` (`counselor` by default, or `admin`). |
| PATCH | `/users/assign` | Admin. Send `studentId` and `counselorId`. Use `null` for the latter to unassign. |
| GET | `/users/assign/plan` | Admin. Suggests a counselor for each of the 100 highest-risk enrolled students without one: each goes, in turn, to the counselor with the lightest weighted load. Returns `counselors`, `students` (with `counselorId`), and `unassignedTotal`. |
| PATCH | `/users/assign/plan` | Admin. Send `assignments`: 1–100 `{ studentId, counselorId }` pairs. Rejects the whole request with 409 if any student already has a counselor or is no longer enrolled. One notification per counselor. |
| GET | `/analytics/overview` | Roster totals, breakdowns by area, grade, and economic status, and factor frequencies among high-risk students. |
| GET | `/analytics/outcomes` | Roster outcomes by exit risk band, with dropout rates and a separate count for exits missing risk. |
| GET | `/analytics/interventions` | Roster intervention counts and ratings by type. For entries at least 30 days old with a baseline, measured change uses the latest score recorded after logging and within 60 days. Accepts the analytics cohort filters. |
| GET | `/analytics/attendance-simulation` | Same cohort filters as overview, plus required integer `gain` of 1–50. |
| GET | `/notifications` | Current user's newest 50 notifications and unread count across the inbox. |
| PATCH | `/notifications/:id/read` | Mark one personal notification read using its MongoDB ObjectId. |
| PATCH | `/notifications/read-all` | Mark all personal notifications read. |
| GET | `/audit-logs` | Admin. Paginated events with optional `action`, `entityType`, `status` (`success` or `failure`), and `actorId` filters. |

**Student CSV import.** Start with an exported roster. Keep the headers ID, Name, Grade, Attendance (%), GPA, Area, Gender, Economic status, Parent education, Distance from school (km), Previous failures, and Scholarship. Columns may be reordered and extra columns are ignored. Leave ID blank to create a student or supply an existing ID to update one. Each ID may appear only once. Enum values and scholarship values are case-insensitive. Scholarship accepts yes/no, true/false, or 1/0. The preview reports changes and validation errors by spreadsheet line. Apply rejects the entire file if any row fails validation.

**Filters and pagination.** Student lists support `search` (case-insensitive name substring), `area`, `economicStatus`, `grade`, `riskLevel`, `assignedCounselorId` (numeric ID or `none`), `attendanceMin`, `attendanceMax`, `gpaMin`, and `gpaMax`. Analytics accepts `area` (`rural`, `semi-urban`, `urban`), `economicStatus` (`low`, `mid`, `high`), and `grade` (1–12). Paginated lists accept `page` (default 1), `limit` (default 20, maximum 100), and comma-separated allowed sort fields. Prefix a field with `-` for descending order. Default sorts are `id` for students, `-id` for interventions, and `-createdAt` for audit logs.

**Intervention types.** Use `counselling`, `parent_meeting`, `academic_support`, `financial_aid`, or `mentorship`.

**Example request.** With a valid access token in the shell variable `ACCESS_TOKEN`, this returns the ten highest-scoring unassigned high-risk students visible to an admin.

```bash
curl -H "Authorization: Bearer $ACCESS_TOKEN" \
  'http://localhost:3000/api/v1/students?riskLevel=high&assignedCounselorId=none&sort=-riskScore&limit=10'
```

Success responses contain `status`, `message`, and `data`. Paginated responses also contain `meta` with `page`, `limit`, `total`, `totalPages`, `hasNextPage`, and `hasPreviousPage`. Error responses include an `error` message. Common statuses are 400 for invalid input, 401 for an invalid session, 403 for denied access, 404 for a missing record or route, and 429 for too many failed login attempts.

## Configuration

The backend loads the first existing file from `backend/.env` and the repository-root `.env`, in that order. Existing process environment variables take precedence. [Backend example](backend/.env.example) · [Web example](web/.env.example)

| Backend variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | Set to `production` to require a JWT secret and suppress error stacks in responses. |
| `PORT` | `3000` | Shared HTTP and Socket.IO port. |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/sdas` | Application and seed database. |
| `JWT_SECRET` | Development fallback | Access-token signing secret. Supply a private value in production. |
| `ACCESS_TOKEN_TTL` | `15m` | JWT lifetime. |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | Refresh-token and refresh-cookie lifetime in days. |
| `COOKIE_SAMESITE` | `lax` | SameSite policy for the secure refresh cookie. |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Comma-separated allowed web origins for HTTP and Socket.IO. |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `900000` | Failed-login counting window in milliseconds. |
| `AUTH_RATE_LIMIT_MAX` | `10` | Failed login requests allowed per client within the window. |
| `JSON_LIMIT` | `1mb` | Maximum JSON request body size. |
| `TRUST_PROXY` | `0` | Trusted reverse-proxy hop count for determining the client IP. |
| `CLIENT_IP_HEADER` | Empty | Optional real-IP header for login throttling. Set only when every request passes through a proxy that overwrites this header. |
| `TEST_MONGODB_URI` | `mongodb://127.0.0.1:27017/sdas_backend_test` | Disposable database used by integration tests. Pass this in the test process environment. |

Vite reads `VITE_API_BASE_URL` (default `/api/v1`) and `VITE_SOCKET_URL` (empty uses the browser origin). Set these in the web environment **before building**. Values prefixed with `VITE_` are public client settings.

## Tests and deployment

| Command from repository root | Result |
| --- | --- |
| `npm test --prefix web` | Runs Vitest coverage of session/request handling, analytics findings, risk guidance, and date formatting. |
| `npm run lint --prefix web` | Runs ESLint on the web app. |
| `npm test --prefix backend` | Runs Node's test runner serially, including Supertest API and authentication tests, proxy behavior, production checks, scoring, and pagination. Requires MongoDB. |
| `npm run build` | Builds static browser assets in `web/dist/`. |
| `npm run preview` | Serves the built frontend locally for inspection. |
| `npm run start-server` | Starts the Node API and socket server. |

**Use a dedicated test database.** Backend integration tests clear collections. To select a local test database explicitly, run `TEST_MONGODB_URI=mongodb://127.0.0.1:27017/sdas_test npm test --prefix backend`. GitHub Actions runs the backend suite with a MongoDB 7 service and runs web lint, tests, and build on pushes to `main` and on pull requests.

**Production layout.** Install backend dependencies and start the API with a persistent MongoDB connection, `NODE_ENV=production`, and a private `JWT_SECRET`. Build the web app and serve `web/dist/` from an HTTPS static host. With the default same-origin API path, forward `/api/*` to the backend preserving the path and cookies. Forward `/socket.io/*` with WebSocket upgrade support, or build with `VITE_SOCKET_URL` set to the HTTPS backend origin. Route other frontend requests to `index.html` so direct links such as `/students/1` work on reload. Set `FRONTEND_ORIGIN` to the deployed frontend origin. Provision staff credentials separately from the disposable demo seed.

### Troubleshooting

| Symptom | Check |
| --- | --- |
| API exits before listening | Verify that MongoDB is running and that `MONGODB_URI` is reachable. The server waits for a database connection before opening its port. |
| The sign-in page loads but API requests fail | Start the API in its own terminal. If you changed `PORT`, update both proxy targets in [the Vite config](web/vite.config.js). |
| Demo admin login fails | Confirm the server points to the database you seeded. On an existing database, use its provisioned staff credentials. |
| Counselor sees an empty roster | Sign in as an admin and assign a student to that counselor. Analytics follows the same roster scope. |
| Login succeeds but a reload returns to sign-in | Check that the browser accepts and sends `sdas_refresh` to `/api/v1/auth/refresh`. Use localhost for development and HTTPS in deployment. Verify the proxy path, cookie policy, and allowed origin. |
| REST works but live updates fail | Verify the socket URL, allowed frontend origin, and proxy support for `/socket.io/` and WebSocket upgrades. |
