# CitizenConnect — Real-Time Government Benefit Eligibility Platform

A full-stack demo application that simulates how a modern government agency could automate benefit eligibility decisions in real time. Applicants apply online, a rules engine instantly evaluates their eligibility, and case workers review flagged applications — all with live chat, audit logging, and PDF decision notices.

> Built to demonstrate **Agentic Engineering**: using AI-assisted development tools to produce production-quality, enterprise-grade applications rapidly.

---

## GDG Talk & Demo

> This project was presented at **GDG Hudson Valley — February 2026** as a live coding demonstration of Agentic Engineering.

[![Watch the GDG Talk on YouTube](https://img.youtube.com/vi/8vt3MCF_PoM/maxresdefault.jpg)](https://youtu.be/8vt3MCF_PoM)

**[Watch on YouTube](https://youtu.be/8vt3MCF_PoM)** — full talk including live build walkthrough and Q&A

**[Download Slides (PDF)](slides/CitizenConnect-GDG-Talk-Slides.pdf)** — deck used during the presentation

---

## Live Demo

> Animated recordings from the running application. GitHub renders WebP natively in all modern browsers.

### 1 — Citizen Applies: Drools Rules Engine Fires Instantly

The rules engine immediately rejects a high-income applicant — no human involved. The flagReason is written to the DB and shown in both the client portal and the worker back-office.

![Citizen onboarding — Drools rejects high-income applicant in real time](screenshots/01-client-onboarding.webp)

---

### 2 — Applicant Updates Profile to Become Eligible

The applicant adjusts their income. The threshold formula (`$2,200 + $550 × (householdSize − 1)`) is re-evaluated on the next application.

![Profile income update — applicant becomes eligible](screenshots/02-profile-update.webp)

---

### 3 — Successful Re-Application Across Multiple Programs

With corrected data, applications for Food Assistance, Health Care, and Student Travel all process correctly through the rules engine.

![Successful re-application across Food, Health, and Travel programs](screenshots/03-reapplication.webp)

---

### 4 — Worker Back-Office: Review Queue, Manual Approval, and Live Chat

A caseworker reviews flagged applications, reads the exact rule that fired, approves or rejects manually, and chats in real time with the applicant via WebSocket.

![Worker portal — queue management, manual approval, real-time WebSocket chat](screenshots/04-worker-portal-chat.webp)

---

### Key Screens

| Client Portal — Benefit Program Dashboard | Client Portal — Rule Decision Outcomes |
|---|---|
| ![Client portal showing all 5 benefit programs](screenshots/client-portal-programs.png) | ![Application statuses driven by Drools rules](screenshots/client-portal-statuses.png) |

| Worker Portal — Application Review Queue | Worker Portal — Kafka → MongoDB Audit Trail |
|---|---|
| ![Worker portal application queue with filters](screenshots/worker-portal-queue.png) | ![Immutable audit log from Kafka events](screenshots/worker-portal-audit.png) |

---

## The Real-World Problem It Solves

Traditional government benefit applications involve:
- Paper forms mailed or dropped off in person
- Weeks of manual review by caseworkers
- No transparency for applicants on decision status
- No audit trail for compliance reviews

**CitizenConnect** replaces that with:
- Online self-service application across multiple benefit programs
- Instant, explainable eligibility decisions driven by a Drools rules engine
- A worker back-office to review flagged cases, override decisions, and chat with applicants in real time
- A Kafka-backed audit trail stored in MongoDB for compliance and operations visibility

---

## Architecture

```
Browser (Angular 21)
  ├── /client/*  →  Applicant Portal
  └── /worker/*  →  Worker Back-Office
           │
           ▼  HTTP / WebSocket (STOMP)
  ┌─────────────────────────────┐
  │     Spring Boot 3.2 API     │
  │   (:8080)                   │
  │                             │
  │  ┌──────────────────────┐   │
  │  │  Drools Rules Engine │   │  ← eligibility decisions
  │  └──────────────────────┘   │
  │  ┌──────────────────────┐   │
  │  │  PDF Notice Service  │   │  ← OpenPDF
  │  └──────────────────────┘   │
  │  ┌──────────────────────┐   │
  │  │  GovData Mock        │   │  ← SSN/age verification
  │  └──────────────────────┘   │
  └────────────┬────────────────┘
               │
       ┌───────┴──────────┐
       │                  │
  PostgreSQL          Apache Kafka
  (applications,    (3 topics: chat,
   chat history,     program events,
   sessions)         audit events)
                          │
                      MongoDB
                   (audit_logs collection)
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Angular 21, TypeScript 5.9, RxJS 7.8 |
| Backend | Java 21, Spring Boot 3.2, Maven 3.9 |
| Rules engine | Drools 8.44 (DRL rule files) |
| Primary database | PostgreSQL 16 (Spring Data JPA) |
| Audit store | MongoDB 7 (Spring Data MongoDB) |
| Messaging | Apache Kafka + WebSocket/STOMP |
| PDF generation | OpenPDF 1.3 |
| Authentication | Spring Security 6, Google OAuth2, local demo login |
| API docs | SpringDoc OpenAPI 2.3 (Swagger UI) |
| Infrastructure | Docker Compose |

---

## Prerequisites

Install these before running the project locally:

| Tool | Minimum version | Check |
|---|---|---|
| **Java (OpenJDK / Temurin)** | 21 | `java -version` |
| **Maven** | 3.9 | `mvn -version` |
| **Node.js** | 20.19 or 22.12 | `node -v` |
| **npm** | 10 | `npm -v` |
| **Docker Desktop** | Latest | `docker -v` |
| **Git** | Any | `git -v` |

> **macOS**: Install Java with `brew install temurin@21`. Install Node with `nvm install 22`.
> **Windows**: Use [Adoptium](https://adoptium.net/) for Java and [nvm-windows](https://github.com/coreybutler/nvm-windows) for Node.

---

## Quickstart (One Command)

```bash
git clone <your-repo-url>
cd antigravity-demo

# 1. Copy and configure environment variables (see section below)
cp .env.example .env
# Edit .env — set DB_PASSWORD at minimum

# 2. Start the entire stack
./scripts/dev-up.sh
```

The script automatically:
1. Validates all prerequisites are installed
2. Starts PostgreSQL in Docker (`apg-postgres` container)
3. Starts Kafka, Zookeeper, Kafdrop, MongoDB, and Mongo Express via Docker Compose
4. Builds and starts the Spring Boot backend on **port 8080**
5. Installs npm dependencies and starts the Angular dev server on **port 4200**

**Stop everything:**
```bash
./scripts/dev-down.sh
```

---

## Access Points

| Service | URL |
|---|---|
| **Client (Applicant) Portal** | http://localhost:4200/client/login |
| **Worker (Caseworker) Portal** | http://localhost:4200/worker/login |
| **Swagger / OpenAPI UI** | http://localhost:8080/swagger-ui.html |
| **Kafdrop (Kafka UI)** | http://localhost:9000 |
| **Mongo Express (Audit DB UI)** | http://localhost:8082 |

---

## Manual Setup (Step by Step)

If you prefer to run services individually:

### 1. Start infrastructure
```bash
docker compose -f docker-compose.kafka.yml up -d
```
This starts: Kafka + Zookeeper, Kafdrop (port 9000), MongoDB (port 27017), Mongo Express (port 8082).

Start PostgreSQL separately:
```bash
docker run -d \
  --name apg-postgres \
  -e POSTGRES_PASSWORD=yourpassword \
  -e POSTGRES_DB=publicconnect_db \
  -p 5432:5432 \
  postgres:16
```

### 2. Start the backend
```bash
cd backend
source ../.env   # loads DB_PASSWORD, GOOGLE_CLIENT_ID, etc.
mvn spring-boot:run
```

Spring Boot will auto-create all database tables on first run (`spring.jpa.hibernate.ddl-auto=update`).

### 3. Start the frontend
```bash
cd frontend
npm install
npm start         # runs ng serve on port 4200
```

The Angular dev server proxies `/api`, `/oauth2`, and `/login/oauth2` to `http://localhost:8080` automatically (configured in `proxy.conf.json`).

---

## Environment Variables

Copy `.env.example` to `.env` and configure:

| Variable | Default | Required | Description |
|---|---|---|---|
| `DB_URL` | `jdbc:postgresql://localhost:5432/publicconnect_db` | Yes | PostgreSQL JDBC URL |
| `DB_USERNAME` | `postgres` | Yes | PostgreSQL username |
| `DB_PASSWORD` | _(none)_ | **Must set** | PostgreSQL password |
| `MONGODB_URI` | `mongodb://localhost:27017/publicconnect_audit` | Yes | MongoDB connection URI |
| `GOOGLE_CLIENT_ID` | _(none)_ | Only for Google login | From Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | _(none)_ | Only for Google login | From Google Cloud Console |
| `KAFKA_BOOTSTRAP_SERVERS` | `localhost:9092` | No | Kafka broker address |
| `KAFKA_CONSUMER_GROUP` | `publicconnect-backend` | No | Consumer group ID |
| `KAFKA_TOPIC_CHAT` | `client-worker-chat` | No | Chat message topic |
| `KAFKA_TOPIC_PROGRAM_EVENTS` | `program-events` | No | Application event topic |
| `KAFKA_TOPIC_MANUAL_REVIEW` | `manual-review-events` | No | Manual review topic |
| `KAFKA_TOPIC_AUDIT_EVENTS` | `audit-events` | No | Audit log topic |

---

## Google OAuth Setup (Optional)

The app works fully with the local demo login. To also support Google Sign-In:

1. Go to [Google Cloud Console](https://console.cloud.google.com/) → APIs & Services → Credentials
2. Create an **OAuth 2.0 Client ID** (Web application type)
3. Add **Authorized JavaScript origins**: `http://localhost:4200` and `http://localhost:8080`
4. Add **Authorized redirect URI**: `http://localhost:8080/login/oauth2/code/google`
5. Copy the Client ID and Secret into your `.env` file

---

## Demo Accounts

### Worker / Caseworker Portal
| Username | Password |
|---|---|
| `supervisor1` | `super1234` |
| `supervisor2` | `super5678` |

### Client / Applicant Portal (local demo)
Any username + password `1234`
Examples: `alice / 1234`, `john / 1234`, `testuser / 1234`

> User data persists across login/logout sessions — when the same username logs back in, their previously created applicant profile and applications are automatically reloaded.

---

## Client Portal — Feature Guide

### 1. Profile Wizard (3 Steps)
New applicants complete a 3-step onboarding form before accessing benefit programs:
- **Step 1 — Personal Info**: First name, last name, SSN (format: `123-45-6789`), date of birth
- **Step 2 — Contact**: Street address, state (dropdown), zip code, country
- **Step 3 — Household**: Monthly income, student status checkbox

All required fields are marked with `*` and validated client-side before submission.
Profile data is saved to PostgreSQL and tied to your login identity.

### 2. Food Assistance
Apply with household size and monthly income. The Drools engine evaluates against the income threshold:

```
Max eligible income = $2,200 + ($550 × (household_size - 1))
```

| Household Size | Income Threshold |
|---|---|
| 1 | $2,200 |
| 2 | $2,750 |
| 3 | $3,300 |
| 4 | $3,850 |

Prior benefit denial + high income flags the application for worker review instead of auto-rejecting.

### 3. Health Care
Eligibility is based on at least one qualifying condition:
- Pregnant
- Has a disability
- Veteran status
- Age 65 or older
- Monthly income ≤ $3,500
- Minor in household + income ≤ $4,500

**Edge case**: Selecting both "Pregnant" and "Male" gender triggers manual worker review (data conflict).

### 4. Student Travel
Requires verified enrollment details: school name, student ID, and enrollment date.
Full approval requires all three plus: full-time student status, age ≤ 30, and a valid enrollment date (not future, not older than 6 years).

### 5. Driver's License
Two parts must both pass:

**Safety Quiz (3 questions — must score ≥ 67%):**
1. 4-way stop right of way → correct: *first arrival*
2. School bus red lights → correct: *stop until lights stop*
3. Wet road driving → correct: *increase following distance*

**15-Second Mini Driving Game:**
- Use ← → arrow keys or the Left/Right buttons
- Dodge red obstacle cars falling from the top
- You have 3 attempts maximum
- Survive 15 seconds without a collision to pass

The backend verifies your age against GovData (mock SSN suffix lookup) and requires age ≥ 18.

### 6. Tech Subsidy
Select your tech occupation (Software Developer, Data Engineer, Tech Founder, etc.) and provide a GitHub URL or portfolio link.

### 7. Application Status
Dashboard polls for status updates every 5 seconds. Possible statuses:
- **Approved** — all eligibility criteria met
- **Pending Review** — flagged for manual caseworker decision
- **Additional Info Required** — missing required data
- **Rejected** — does not meet current program criteria

### 8. PDF Decision Notice
Each application has a **View Notice** button that downloads a generated PDF containing the decision, reason, and applicant details.

### 9. Live Chat
Click **Chat Now** from the dashboard to open a chat room with a caseworker. Messages are delivered in real time via WebSocket/STOMP backed by Kafka.

---

## Worker Portal — Feature Guide

### 1. Portfolio Snapshot
The overview tab shows:
- **Total Applications** count
- **Pending Review Queue** count (applications awaiting caseworker action)
- **Rejected** count
- **Status Breakdown** donut chart (Approved / Pending / Rejected)
- **Program Volume** bar chart (applications per program type)

Auto-refreshes every 5 seconds.

### 2. Program Search
Search all applications with filters:
- **Queue mode**: All Applications vs. Pending Review only
- **Free-text search**: by applicant name, account number, or program type
- **Program filter**: Food, Health, Travel, License, Tech
- **Status filter**: any status value

### 3. Application Actions
For each application a worker can:
- **View Application** — opens a detail modal with all submitted data
- **Rules Flow** — opens the Drools rule explainability viewer for that application
- **View Notice** — downloads the PDF decision notice
- **Approve** — overrides the current status to APPROVED
- **Reject** — prompts for a rejection reason, overrides status to REJECTED

### 4. Rules Flow Viewer

This is the key explainability feature. For any application:

1. Click **Rules Flow** on any row
2. The modal shows each Drools rule that applies to that program
3. The rule that **matched and fired** is highlighted in green
4. You see:
   - **Rule name**: e.g. `Food - Income too high`
   - **When (condition)**: human-readable translation of the DRL condition
   - **System Result**: what the rule sets the status to
   - **Why**: the `flagReason` text stored on the application

**How to find which rule caused a decision:**
The `flagReason` field on every application stores the exact explanation set by the rule that fired. This is visible in:
- The application detail modal (worker portal)
- The Rules Flow viewer (highlighted step)
- The audit log (under "Details" column)
- The PostgreSQL `program_application` table as the `flag_reason` column

### 5. Account Search
Look up all applications for a specific applicant by account number (format: `ACC-XXXXXXXX`). Useful when a caseworker receives a call from an applicant who references their account.

### 6. Audit Search
Search the Kafka → MongoDB audit trail by account number. Shows a timestamped log of every significant event:
- Applicant profile created/updated
- Application submitted (with program type)
- Worker approve/reject decision
- Chat room opened/joined/ended

### 7. Live Chat Queue
Two columns:
- **Waiting for Supervisor**: applicants who opened a chat but haven't been assigned yet → click **Join Chat**
- **Assigned to You**: your active chat rooms → click **Open** to reply, **End** to close

---

## Drools Rules Engine — How It Works

### Where the rules live
```
backend/src/main/resources/rules/
  ├── food-rules.drl       # Food Assistance eligibility
  ├── health-rules.drl     # Health Care eligibility
  ├── travel-rules.drl     # Student Travel eligibility
  ├── license-rules.drl    # Driver's License eligibility
  ├── TechGrantRules.drl   # Tech Subsidy eligibility
  └── eligibility.drl      # Shared base rules
```

### How rules fire
When an application is submitted, the backend:
1. Creates an in-memory Drools `KieSession`
2. Inserts the application object (e.g. `FoodAssistanceApplication`) into the session
3. Calls `fireAllRules()` — Drools evaluates ALL rules whose `when` conditions match
4. Rules that match execute their `then` block, setting `status` and `flagReason`
5. The session is disposed and the application (now with its decision) is saved to PostgreSQL

### Rule execution order
Rules evaluate in order. Because each rule checks `status == PENDING` in its `when` clause,
only the first matching rule changes the status. Subsequent rules that also require `PENDING`
will no longer match after the status changes, effectively creating a priority chain.

### Finding which rule fired
Three ways to trace a decision:

**Option 1 — Worker Portal (no code)**
Open the application in the Worker Portal → click Rules Flow → the matched rule is highlighted in green.

**Option 2 — Database query**
```sql
SELECT id, program_type, status, flag_reason, submission_date
FROM program_application
WHERE applicant_id = <id>
ORDER BY submission_date DESC;
```
The `flag_reason` column contains the exact text set by the rule that fired.

**Option 3 — Audit logs (MongoDB)**
```
GET http://localhost:8080/api/audit/logs?accountNumber=ACC-XXXXXXXX&limit=50
```
Or browse via Mongo Express at http://localhost:8082 → `publicconnect_audit` database → `audit_logs` collection.

### Rule breakdown by program

**Food Assistance** (`food-rules.drl`)

| Rule | Condition | Outcome |
|---|---|---|
| Missing required data | `householdSize <= 0` OR income is null | ADDITIONAL_INFO_REQUIRED |
| Prior denial + other aid + income ≥ $3,000 | All three flags true | PENDING_REVIEW |
| Suspicious profile | Prior denial + income ≥ $4,500 | PENDING_REVIEW |
| Eligible | Income ≤ threshold (2200 + householdSize×550) | APPROVED |
| Income too high | Income > threshold | REJECTED |

**Health Care** (`health-rules.drl`)

| Rule | Condition | Outcome |
|---|---|---|
| Conflicting pregnancy data | Pregnant=true AND Gender=MALE | PENDING_REVIEW |
| Priority condition | Any of: pregnant, disabled, veteran, age≥65, income≤$3,500, minor+income≤$4,500 | APPROVED |
| Additional verification | Income > $4,500 AND pre-existing conditions | PENDING_REVIEW |
| Ineligible fallback | None of the above matched | REJECTED |

**Student Travel** (`travel-rules.drl`)

| Rule | Condition | Outcome |
|---|---|---|
| Missing enrollment | School name/ID/date blank | ADDITIONAL_INFO_REQUIRED |
| Date out of range | Enrollment date in future or >6 years ago | PENDING_REVIEW |
| Eligible | Full-time student, age≤30, valid enrollment | APPROVED |
| Ineligible fallback | None matched | REJECTED |

**Driver's License** (`license-rules.drl`)

| Rule | Condition | Outcome |
|---|---|---|
| Identity mismatch | Claimed age ≠ GovData official age | PENDING_REVIEW |
| Quiz below threshold | Score < 67% | PENDING_REVIEW |
| Driving test failed | `gamePassed == false` | ADDITIONAL_INFO_REQUIRED |
| Underage | Official age < 18 | REJECTED |
| Approve | Age≥18, gamePassed, quiz≥67%, identity match | APPROVED |

### How to add a new rule
1. Open the relevant `.drl` file
2. Copy an existing rule block as a template
3. Change the rule name (must be unique in the package)
4. Update the `when` conditions using Drools constraint syntax
5. Set the appropriate `status` and `flagReason` in the `then` block
6. Restart the backend — Drools re-compiles the rules on startup

---

## Project Structure

```
antigravity-demo/
├── backend/                              # Spring Boot API (Java 21)
│   └── src/main/
│       ├── java/com/example/dmv/
│       │   ├── config/                   # Security, Drools, Kafka, WebSocket, Cache config
│       │   ├── controller/               # REST controllers (Applicant, Program, Chat, Audit, License, Rules, User)
│       │   ├── dto/                      # Request/Response DTOs (chat events, audit events)
│       │   ├── model/                    # JPA entities (Applicant, ProgramApplication subtypes, ChatRoom, ChatMessage)
│       │   ├── repository/               # Spring Data JPA + MongoDB repositories
│       │   └── service/                  # Business logic (ChatMessaging, PDF, GovData, Audit, ProgramEvents, Kafka)
│       └── resources/
│           ├── application.properties    # All config — values injected from env vars
│           └── rules/                    # Drools .drl eligibility rule files
├── frontend/                             # Angular 21 SPA
│   └── src/app/
│       ├── components/                   # client-portal, worker-portal, chat-widget, login
│       ├── services/                     # auth, applicant, program, chat, license
│       ├── models/                       # applicant.ts, program-application.ts
│       ├── app.routes.ts                 # Route definitions
│       └── auth.guard.ts                 # Route guard (role-based access)
├── docker-compose.kafka.yml              # Kafka + Zookeeper + Kafdrop + MongoDB + Mongo Express
├── scripts/
│   ├── dev-up.sh                         # Full stack startup (one command)
│   └── dev-down.sh                       # Full stack teardown
├── .env.example                          # Environment variable template (safe to commit)
├── .gitignore
├── README.md                             # This file
└── TECHNICAL_SPEC.md                     # Deep technical reference
```

---

## Security Notes

- **`.env` is git-ignored** — never committed. Only `.env.example` (with placeholder values) is tracked.
- **`application.properties`** uses `${ENV_VAR:placeholder}` syntax — no real credentials ever appear in code.
- **Demo credentials** (`supervisor1/super1234`, client `1234`) are intentional demo-only values, clearly documented.
- **Google OAuth client secret** is loaded from environment only, never hardcoded.
- Before pushing to any remote, verify with:
  ```bash
  git diff HEAD -- .env 2>/dev/null | head     # should show nothing
  grep -r "client-secret\|DB_PASSWORD" backend/src/ --include="*.java"  # should show nothing
  ```
