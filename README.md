# OJI Employee Management System (EMS)

A small full-stack app for an HR team, styled after the OJI brand (ojionline.in: warm orange, deep red,
cream backgrounds, the Wix Madefor font served from the app itself): sign in, onboard new hires, track daily attendance and
process exits. Everything runs in Docker and opens at **http://employee.stpl**.

![stack](https://img.shields.io/badge/React-TypeScript-blue) ![api](https://img.shields.io/badge/FastAPI-Python%203.12-green) ![db](https://img.shields.io/badge/PostgreSQL-16-336791) ![proxy](https://img.shields.io/badge/Nginx-reverse%20proxy-009639)

## Live demo

**👉 https://oji-ems.onrender.com**

Sign in with `hr@employee.stpl` / `Password@123` (or open **Demo accounts** on the login page and pick one).
Works on phones and in private browser windows.

> Hosted on Render's free plan (see `render.yaml` and `Dockerfile.cloud`). It sleeps after 15 minutes
> without visitors, so the first visit can take about a minute to load. Emails are not sent in the cloud
> (no Mailpit there); run the app locally with the Quick start below to see the full setup.

---

## 1. Quick start

You only need **Docker** (Docker Desktop on Windows / macOS, or Docker Engine + Compose v2 on Linux).

### Step 1 - add the hosts entry

Add this line to your hosts file:

```
127.0.0.1   employee.stpl
```

| OS | File |
|---|---|
| macOS / Linux | `/etc/hosts` (edit with `sudo`) |
| Windows | `C:\Windows\System32\drivers\etc\hosts` (open Notepad **as Administrator**) |

### Step 2 - create the env file

```bash
cp .env.example .env        # Windows PowerShell: copy .env.example .env
```

The defaults work as they are. Every variable is explained inside `.env.example`.

### Step 3 - start everything

```bash
docker compose up --build
```

The first build takes a few minutes. When the backend log says `Starting API on port 8000`,
open **http://employee.stpl** (type the full `http://`, otherwise some browsers search for it).

### Reset to a clean, re-seeded app

```bash
docker compose down -v
docker compose up --build
```

`-v` removes the database and uploads volumes, so the seed data is loaded again on start.

### Share a public link (phones, anyone with the link)

`http://employee.stpl` only works on this computer (it comes from the hosts file). To let anyone open
the app from any phone or browser, start a free Cloudflare quick tunnel (no account needed):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-public-link.ps1   # prints + copies https://<random>.trycloudflare.com
powershell -ExecutionPolicy Bypass -File scripts\stop-public-link.ps1    # turns the link off
```

- The tunnel runs on Windows itself (not in Docker: Docker Desktop kept dropping its connection) and
  points at `127.0.0.1:8080`, a second nginx entry that is not reachable from the network and does not
  expose Prometheus.
- The link works while this computer is on, awake and online. It **changes every time the tunnel
  restarts** (e.g. after a reboot): run the script again and share the new link.
- Anyone with the link can sign in with the seed accounts, so set a random `JWT_SECRET` in `.env`
  before sharing (the default value is public in this repo).
- For a permanent link, deploy the stack to a cloud host instead.

---

## 2. Seed accounts

All seed accounts use the password **`Password@123`** (set by `SEED_PASSWORD` in `.env`).

| Role | Email | Name | Notes |
|---|---|---|---|
| Admin | `admin@employee.stpl` | Aarav Kapoor | CEO, full access |
| HR | `hr@employee.stpl` | Priya Sharma | HR manager |
| Employee | `ananya.iyer@employee.stpl` | Ananya Iyer | Engineering lead, manager of Rahul, Karan and Arjun (approves their leave) |
| Employee | `rahul.verma@employee.stpl` | Rahul Verma | Engineering; 2 days of approved casual leave in the past |
| Employee | `karan.mehta@employee.stpl` | Karan Mehta | Engineering; earned leave booked for later |
| Employee | `sneha.patel@employee.stpl` | Sneha Patel | Sales manager of Vikram and Neha (sees **Leave requests**); on sick leave today |
| Employee | `vikram.singh@employee.stpl` | Vikram Singh | Sales; a **pending** leave request waiting for Sneha / HR |
| Employee | `arjun.nair@employee.stpl` | Arjun Nair | **Notice period** (approved exit) |
| Employee | `neha.gupta@employee.stpl` | Neha Gupta | **Onboarding** (2 of 5 items done) |

Every employee has about 35 days of attendance history (some late days, half days and absences).
**Today is left empty** so you can try check-in / check-out yourself.

---

## 3. Useful URLs

| URL | What |
|---|---|
| http://employee.stpl | the app |
| http://employee.stpl/api/docs | Swagger / OpenAPI docs (click **Authorize** and paste a token from `/api/auth/login`) |
| http://employee.stpl/api/openapi.json | OpenAPI spec (a copy is in [`docs/openapi.json`](docs/openapi.json)) |
| http://employee.stpl/api/health | health check (also checks the database) |
| http://employee.stpl/prometheus/ | Prometheus, scraping the backend metrics |
| http://employee.stpl/mail/ | Mailpit inbox: every email the app sends (welcome, password reset, leave, exit) lands here |

---

## 4. Architecture

```
                 browser
                    |
                    |  http://employee.stpl  (port 80, the only published port)
                    v
            +---------------+
            |  proxy        |  nginx
            |  (port 80)    |
            +---------------+
              |     |     \         \
   /          |     | /api \ /prometheus/  \ /mail/
              v     v       v               v
     +----------+ +---------+ +------------+ +---------+
     | frontend | | backend | | prometheus | | mailpit |
     | nginx +  | | FastAPI | |            | |  inbox  |
     | React    | |         |<-- scrapes /api/metrics  |
     +----------+ +---------+ +------------+ +---------+
                       |   \________ SMTP :1025 ______^
                       |
                       v
                  +---------+
                  |   db    |  PostgreSQL 16, named volume db_data
                  +---------+
```

| Service | Image / build | Exposed to host | Notes |
|---|---|---|---|
| `proxy` | `proxy/Dockerfile` (nginx) | **port 80** | `server_name employee.stpl`, `/` to frontend, `/api` to backend |
| `frontend` | `frontend/Dockerfile` (multi-stage: node build -> nginx) | no | production build, no dev server |
| `backend` | `backend/Dockerfile` (python 3.12 slim) | no | runs migrations + seed on start, then uvicorn |
| `db` | `postgres:16-alpine` | no | healthcheck with `pg_isready`, data in volume `db_data` |
| `prometheus` | `prom/prometheus` | no | reached through the proxy at `/prometheus/` |
| `mailpit` | `axllent/mailpit` | no | catches all outgoing email (SMTP on 1025); inbox at `/mail/` |

Start-up order is controlled with healthchecks:
`db` (healthy) -> `backend` (healthy, `/api/health` returns 200) -> `proxy`.

---

## 5. Tech choices and why

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 18 + TypeScript + Vite | suggested in the brief; TypeScript catches mistakes early; Vite builds fast |
| Styling | Tailwind CSS | quick to build a responsive layout (360 px phone to 1440 px desktop) without writing much CSS |
| Routing | React Router 6 | standard for SPAs |
| HTTP | plain `fetch` with a small wrapper | no need for axios; the wrapper adds the token and refreshes it on 401 |
| Backend | FastAPI (Python 3.12) | input validation with Pydantic, automatic OpenAPI/Swagger docs, simple to read |
| ORM | SQLAlchemy 2.0 | most used Python ORM, works with Postgres and SQLite (tests) |
| Migrations | Alembic | migrations are versioned files in the repo (`backend/alembic/versions`) |
| Database | PostgreSQL 16 | relational, reliable, free |
| Passwords | bcrypt | slow hash with salt, made for passwords |
| Auth | JWT access token (15 min) + refresh token in an http-only cookie (7 days) | access token lives only in memory (not localStorage), the refresh token cannot be read by JavaScript |
| Proxy | Nginx | small, fast, simple config for static files + reverse proxy |
| Monitoring | prometheus-fastapi-instrumentator + Prometheus | request count / latency metrics with 3 lines of code |
| Tests | pytest + FastAPI TestClient | fast tests on SQLite, run inside the backend container |
| CI | GitHub Actions | lint, tests, frontend build, docker build and a smoke test on every push |
| Email | Python `smtplib` + Mailpit | the standard library is enough to send mail; Mailpit catches every message in Docker so nothing reaches real inboxes, and swapping `SMTP_HOST` for a real provider is the only change for production |
| Dark mode | Tailwind `darkMode: "class"` + CSS variables | the grey / status scales are variables re-stepped under `.dark`, so the whole app switches without a `dark:` class on every element |

---

## 6. Features

### Core (all done)

**Roles** - Admin, HR, Employee. Every endpoint checks the role on the server
(`backend/app/deps.py`: `require_hr`, `require_admin`, and "own record or HR" checks).
Hidden buttons in the UI are only for convenience. The tests in `backend/tests/test_roles.py`
call every HR endpoint as an employee and expect `403`.

1. **Authentication**
   - email + password login, passwords hashed with bcrypt
   - short-lived JWT access token + refresh token in an http-only, SameSite=Strict cookie
   - logout (invalidates refresh tokens using `token_version`)
   - change password screen; new hires are forced to change their temporary password
   - **forgot password**: a signed reset link that expires after `PASSWORD_RESET_MINUTES` (30) and works
     only once (it is tied to the current password hash). The answer is the same for unknown emails.
     The link is emailed (see **Email notifications**); while `PASSWORD_RESET_SHOW_LINK=true` it is also
     shown on screen as a demo shortcut. A reset also unlocks the account and signs out every device.
   - **HR password reset**: HR gives an employee a new temporary password (Admin only for HR / Admin accounts)
   - login page: show / hide password, Caps Lock warning, "keep me signed in" (otherwise the session
     ends when the browser closes), a warning 2 attempts before lockout with the minutes left,
     return to the page you asked for after login, and one-click demo accounts for reviewers
   - account locks for 15 minutes after 5 wrong passwords
   - deactivated or exited employees cannot log in, and their existing tokens stop working at once
2. **Employee directory** - create, view, edit, deactivate / reactivate; search by name or ID;
   filter by department and status; pagination. Employees see their own profile and can edit only
   phone and address.
3. **Onboarding** - a new employee starts in *Onboarding* and gets a generated temporary password
   (shown once to HR). A 5-item checklist is created from a template. HR ticks items; the employee
   sees the checklist and uploads documents (PDF / PNG / JPG, max 5 MB, file header is checked too).
   HR can mark the employee *Active* only when every item is done.
4. **Attendance** - check-in / check-out once per day, time taken from the server clock.
   Hours are calculated; under `HALF_DAY_HOURS` (default 4) is a *Half day*; check-in after
   `OFFICE_START_TIME` (default 09:30) is *Late*; no check-in on a weekday is *Absent*, or *On leave*
   when the day is covered by approved leave.
   Employees see a monthly table. HR sees a daily view (date range, department and status filters),
   can correct an entry with a required reason (saved in the audit log) and can export a month to CSV.
5. **Exit** - employee submits a resignation (reason + proposed last day) or HR starts an exit.
   HR approves -> *Notice period* and a 4-item exit checklist is created. HR closes the exit when
   the checklist is done, or it closes automatically after the last working day -> *Exited*, login
   blocked, records kept.
6. **Dashboard** - Employee: today's check-in card, this month's summary, pending onboarding items.
   HR / Admin: also present / absent / late / on leave today, pending leave requests, open
   onboardings and exits, a 30-day attendance trend chart, and headcount by status and by department.

### Bonus (done)

- **Leave management** - *Casual*, *Sick* and *Earned* leave with yearly quotas (12 / 10 / 15 working
  days, set in `.env`). Employees apply on **My leave** and see their balance (used, waiting, left).
  The employee's **manager or HR** approves or rejects (a reason is required to reject) on
  **Leave requests**; managers see only their direct reports, and nobody decides their own leave.
  Weekends are not counted, casual / earned leave cannot start in the past, sick leave can be
  applied up to 30 days after, overlapping requests are refused, and pending days are held from the
  balance. Pending leave, or approved leave that has not started, can be cancelled. Approved leave
  shows as **On leave** in attendance, the HR report (filter by status) and the dashboards.
- **Email notifications** - sent with `smtplib` to **Mailpit**, a mail catcher running in Docker:
  open **http://employee.stpl/mail/** to read them. Emails: welcome with the temporary password,
  password reset link, HR password reset, leave applied (to the manager and HR), leave approved /
  rejected, resignation submitted (to HR and the manager), exit started / approved / rejected /
  completed. Sending happens in a background thread after the database commit, so a slow mail server
  never slows the API. Set `SMTP_HOST` to a real server to send real mail (empty = log only).
- **Dark mode** - light / dark / system toggle in the header and on the sign-in pages. The choice is
  saved per device and applied before the first paint, so there is no white flash.
- **Audit log** - read-only screen: attendance corrections, status changes, role changes, account
  changes, password changes, lockouts.
- **Automated tests** - 113 tests: unit tests for the attendance rules, API tests for auth, role
  checks, leave rules, emails and the main flows.
  ```bash
  docker compose run --rm backend pytest
  ```
- **CI pipeline** - `.github/workflows/ci.yml`: ruff lint + pytest, TypeScript type check + build,
  then builds all Docker images, starts the stack and checks health, login and the frontend.
- **Health and metrics** - `/api/health` (checks the DB too) and Prometheus metrics, with a
  Prometheus container in the compose file.
- **Basic accessibility** - every form input has a label, keyboard focus rings, modals close with Esc.
- **Simple charts** - headcount bars and a 30-day attendance trend (stacked columns with a legend,
  hover / keyboard tooltip and a table view) on the HR dashboard, in plain CSS, no chart library.

### Not done

- Holiday calendar (only Saturday / Sunday are treated as non-working days, also for leave)
- HTTPS with a self-signed certificate (the public link is served over HTTPS by Cloudflare)
- Grafana dashboard (Prometheus only)

---

## 7. Assumptions

- **Timezone**: all times use `APP_TIMEZONE` (default `Asia/Kolkata`) and are taken from the server.
- **Working days** are Monday to Friday. Weekends are shown as *Weekend*, not *Absent*.
- **Late** = check-in after `OFFICE_START_TIME` (09:30). A day can be late *and* have enough hours;
  if hours are under the threshold it is shown as *Half day* (half day wins).
- **Forgot to check out**: on a past day with check-in but no check-out the hours are unknown, so it
  is shown as *Half day*. HR can fix it with a correction.
- **HR-started exits** are approved straight away (HR is the approver). Employee resignations wait
  for HR approval. HR cannot approve their own resignation.
- **Exit on last working day**: an hourly background job (and every login) moves approved exits
  whose last working day has passed to *Exited*, even if the checklist is not finished; HR can still
  finish the checklist later. Closing an exit *early* requires the checklist to be complete.
- **Deactivate** blocks login but does not change the HR status; it is for cases like a long leave or
  a security issue. *Exited* is the permanent state.
- **Only Admin** can create HR / Admin accounts and change roles. HR can create employees only.
- **Every user is also an employee** (admin and HR too), so they can check in like everyone else.
- **Uploaded files** are stored in a Docker volume (`uploads`) with random file names; the original
  name is kept in the database.
- **Exited employees** are not shown in the attendance report / export (their old records are kept).
- **Leave** counts working days only and is charged to the year it starts in (a request cannot cross
  into the next year). A check-in on a leave day wins: the day shows as worked, not *On leave*.
- **Who approves leave**: the employee's manager (`manager_id`) or any HR / Admin user.
- **Employee ID** format is `EMP0001`, generated from the database id.

---

## 8. Known issues / limitations

- No `package-lock.json` is committed yet, so `npm install` in the frontend image may pick newer
  patch versions within the `^` ranges in `package.json`.
- The access token is kept in memory, so each new browser tab calls `/api/auth/refresh` once on load.
- Prometheus and the Mailpit inbox have no login; they are only meant for local use (both are
  blocked on the public link).
- The CSV export and attendance report build rows in Python; fine for a small company, would need
  pagination / SQL aggregation for thousands of employees.

---

## 9. Project structure

```
.
|-- docker-compose.yml        all services
|-- .env.example              every variable with a safe default
|-- proxy/                    nginx reverse proxy (Dockerfile + nginx.conf)
|-- frontend/                 React + TypeScript app
|   |-- Dockerfile            multi-stage: node build -> nginx
|   `-- src/
|       |-- api/              fetch wrapper (token refresh) + types
|       |-- auth/             AuthContext (login state)
|       |-- components/       layout, checklist, documents, modals...
|       `-- pages/            one file per screen
|-- backend/                  FastAPI app
|   |-- Dockerfile
|   |-- start.sh              migrate -> seed -> start uvicorn
|   |-- alembic/versions/     database migrations
|   |-- app/
|   |   |-- main.py           app setup, routers, metrics, health, hourly exit job
|   |   |-- models.py         database tables
|   |   |-- schemas.py        request / response validation
|   |   |-- deps.py           current user + role checks
|   |   |-- security.py       bcrypt + JWT
|   |   |-- errors.py         consistent error format
|   |   |-- seed.py           seed data
|   |   |-- mailer.py         builds and sends emails (SMTP in a background thread)
|   |   |-- notifications.py  the emails the app sends
|   |   |-- routers/          one file per feature
|   |   `-- services/         attendance rules, leave rules, checklists, exit logic
|   `-- tests/                pytest
|-- monitoring/prometheus.yml
|-- docs/                     ER diagram + OpenAPI spec
`-- .github/workflows/ci.yml  CI pipeline
```

---

## 10. API

Full interactive docs: **http://employee.stpl/api/docs**. Every error has the same shape:

```json
{ "error": { "code": "validation_error", "message": "Invalid input", "details": [{ "field": "email", "message": "..." }] } }
```

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `/refresh`, `/logout`, `/change-password`, `/forgot-password`, `/reset-password`, `GET /api/auth/reset-password/validate`, `GET /api/auth/me` |
| Employees | `GET/POST /api/employees`, `GET/PATCH /api/employees/{id}`, `POST .../deactivate`, `.../reactivate`, `.../reset-password`, `GET/PATCH /api/employees/me`, `GET /api/departments` |
| Onboarding | `GET /api/onboarding`, `GET /api/employees/{id}/checklist?kind=`, `PATCH /api/checklist-items/{id}`, `POST /api/employees/{id}/activate`, documents upload / list / download |
| Attendance | `POST /api/attendance/check-in`, `/check-out`, `GET /today`, `GET /me?month=`, `GET /report`, `PUT /correct`, `GET /export?month=` |
| Exits | `POST /api/exits/resign`, `POST /api/exits`, `GET /api/exits`, `POST /api/exits/{id}/approve`, `/reject`, `/close` |
| Leave | `POST /api/leaves`, `GET /api/leaves/me`, `GET /api/leaves?status=` (manager / HR), `POST /api/leaves/{id}/approve`, `/reject`, `/cancel` |
| Dashboard | `GET /api/dashboard/me`, `GET /api/dashboard/hr` |
| Audit | `GET /api/audit-logs` |
| Ops | `GET /api/health`, metrics at `/api/metrics` (internal only, blocked at the proxy) |

Database schema: [`docs/database.md`](docs/database.md).

---

## 11. Local development without Docker (optional)

```bash
# backend (uses SQLite by default)
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head && python -m app.seed
uvicorn app.main:app --reload

# frontend (in another terminal) - vite proxies /api to localhost:8000
cd frontend
npm install
npm run dev
```

---

## 12. Screen recording

Demo video (login, onboarding, attendance and exit on desktop and mobile widths): _link to be added_
