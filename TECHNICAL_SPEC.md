# CitizenConnect — Technical Specification

---

## Executive Summary

### What This Project Demonstrates

Government agencies process thousands of benefit applications every day — food assistance, health care, student travel, driver's licenses, tech grants. Traditionally, eligibility decisions live inside legacy code, spreadsheets, or the heads of experienced caseworkers. When a decision is wrong, nobody knows **which rule failed**, **why it fired**, or **what to fix**.

**CitizenConnect** demonstrates a modern approach to this problem: a full-stack government benefit portal where **every eligibility decision is powered by a declarative rules engine (Drools)**, and every outcome is **fully explainable to both technical and non-technical staff**.

---

### The Unique Differentiator — Back Office Explainability

Most rule-based systems give you a decision. CitizenConnect gives you the decision **and the reasoning trail**.

Every time an application is processed, Drools fires a rule, sets the outcome (`APPROVED`, `PENDING_REVIEW`, `REJECTED`, `ADDITIONAL_INFO_REQUIRED`), and writes a **human-readable explanation** into the `flagReason` field. That explanation is immediately visible to:

- **Back Office workers** in the Worker Portal — they can open any application and read exactly which rule fired and why
- **Supervisors** in the Rules Flow Viewer — a live, visual decision tree showing the exact path each application traveled through the rule set
- **Auditors** in the Audit Search — an immutable MongoDB log of every event, including the rule outcome and the reason it fired
- **Engineers** via SQL or the Audit API — queryable rule trace with timestamp, actor, and rule message

This means a Back Office reviewer can investigate a flagged application in under 60 seconds without involving a developer. A supervisor can verify whether the rules are behaving as policy intended without reading code. An auditor can reconstruct the complete decision history for any applicant.

---

### Why a Rules Engine Instead of Code?

| Traditional coded logic | CitizenConnect with Drools |
|---|---|
| Business rules live in `if/else` Java code | Rules live in `.drl` files as named, readable statements |
| Changing a threshold requires a developer + deployment | Change a number in a `.drl` file and restart the server |
| No trace of which branch was taken | Every application records which named rule fired |
| Business analysts can't read or validate rules | `.drl` syntax reads close to natural language |
| Adding a new rule risks breaking existing logic | Each rule is isolated; the engine handles conflict resolution |
| Decision audit requires log parsing | Built-in `flagReason` field exposed through the Worker Portal |

---

### Architecture at a Glance

```
Citizen applies online  →  Angular SPA  →  Spring Boot API
                                                    │
                                          Drools Rule Engine
                                          (fires named rules)
                                                    │
                            ┌───────────────────────┤
                            │                       │
                      flagReason              Kafka Event
                      written to DB          (audit trail)
                            │                       │
                    Worker Portal UI          MongoDB Store
                    (BO team reads it)        (audit search)
```

---

### Who This Architecture Serves

| Role | What they get |
|---|---|
| **Citizen / Applicant** | Instant eligibility decision with a downloadable PDF notice |
| **Back Office Worker** | A clear, plain-English reason for every outcome — no black-box decisions |
| **Policy Analyst** | Rule files they can read and propose changes to, without touching code |
| **Supervisor** | Visual Rules Flow Viewer showing the live decision tree |
| **Auditor** | Immutable, searchable event log from Kafka → MongoDB |
| **Engineer** | Clean separation of rules from application code; extend without refactoring |

---

> This document is the deep technical reference. For a feature walkthrough and setup guide, see [README.md](README.md).

---

## Table of Contents

1. [System Architecture](#1-system-architecture)
2. [REST API Reference](#2-rest-api-reference)
3. [Drools Rule Engine — Internals & Rule Authoring](#3-drools-rule-engine--internals--rule-authoring)
4. [Rule Breakdown by Program](#4-rule-breakdown-by-program)
5. [Back Office Guide — Reading the Rules Flow](#5-back-office-guide--reading-the-rules-flow)
6. [Kafka Topics & Message Schemas](#6-kafka-topics--message-schemas)
7. [Database Schema](#7-database-schema)
8. [Authentication & Security Model](#8-authentication--security-model)
9. [WebSocket / STOMP Chat Architecture](#9-websocket--stomp-chat-architecture)
10. [PDF Generation](#10-pdf-generation)
11. [GovData Mock Service](#11-govdata-mock-service)
12. [How to Extend the System](#12-how-to-extend-the-system)

---

## 1. System Architecture

```
┌──────────────────────────────────────────────────────────┐
│                   Browser (Angular SPA)                  │
│  Client Portal  │  Worker Portal  │  WebSocket (STOMP)   │
└────────┬────────┴────────┬────────┴────────┬─────────────┘
         │ HTTP/REST        │ HTTP/REST        │ WS
         ▼                  ▼                  ▼
┌──────────────────────────────────────────────────────────┐
│              Spring Boot 3.2  (port 8080)                │
│                                                          │
│  Controllers (REST)     WebSocket Broker (STOMP)         │
│  ├─ ApplicantController  └─ /modern-serve-ws             │
│  ├─ ProgramController       /topic/{roomId}              │
│  ├─ LicenseController                                    │
│  ├─ ChatController       Services                        │
│  ├─ AuditController      ├─ ProgramEventPublisher        │
│  ├─ RulesController      ├─ AuditEventService            │
│  └─ UserController       ├─ ChatMessagingService         │
│                          ├─ ChatRoomService              │
│  Drools 8.44             ├─ LicenseService               │
│  └─ KieContainer         ├─ PdfService (OpenPDF)         │
│     └─ KieSession        └─ GovDataService               │
└──────┬──────────┬──────────────────┬────────────────────┘
       │ JPA      │ MongoDB           │ Kafka
       ▼          ▼                   ▼
┌──────────┐  ┌──────────┐  ┌─────────────────────────┐
│ Postgres │  │ MongoDB  │  │ Apache Kafka             │
│  port    │  │  port    │  │  program-events          │
│  5432    │  │  27017   │  │  manual-review-events    │
└──────────┘  └──────────┘  │  audit-events            │
                             │  chat-events             │
                             └─────────────────────────┘
```

### Service Responsibilities

| Layer | Technology | Role |
|---|---|---|
| Frontend SPA | Angular 21 | Client and worker UIs, WebSocket chat |
| REST API | Spring Boot 3.2 / Java 21 | Handles all HTTP requests, runs Drools, publishes Kafka events |
| Rules Engine | Drools 8.44 (KIE) | Fires eligibility rules from `.drl` files at application time |
| Primary DB | PostgreSQL 16 (JPA/Hibernate) | Applicant profiles, program applications, chat rooms/messages |
| Audit Store | MongoDB 7 | Immutable audit log consumed from Kafka |
| Message Bus | Apache Kafka | Decouples program events, audit events, chat messages |
| Real-time chat | Spring WebSocket + STOMP | Pushes messages to browser without polling |
| PDF | OpenPDF | Generates official decision notice PDFs on demand |
| Identity Provider | Google OAuth2 | Real user login for client portal (demo also supports local login) |

---

## 2. REST API Reference

Base URL: `http://localhost:8080`

Swagger UI: `http://localhost:8080/swagger-ui/index.html`

OpenAPI JSON: `http://localhost:8080/v3/api-docs`

---

### 2.1 Applicant Profiles — `/api/applicants`

#### `POST /api/applicants/register`
Creates a new applicant profile. Generates an `accountNumber` (`ACC-{8-char UUID}`) automatically.

**Request body:**
```json
{
  "firstName": "Jane",
  "lastName": "Doe",
  "dob": "1990-05-15",
  "address": "123 Main St",
  "state": "NY",
  "zipCode": "10001",
  "country": "US",
  "ssn": "123-45-6789",
  "monthlyIncome": 2800.00,
  "student": false
}
```

**Validation (server-side):**
- `firstName`, `lastName`: non-blank
- `ssn`: must match `^\d{3}-\d{2}-\d{4}$`
- `zipCode`: must match `^\d{5}(?:-\d{4})?$`
- `dob`: not null, not in future, not older than 120 years
- `monthlyIncome`: not null, >= 0

**Response:** `200 OK` with saved `Applicant` JSON (includes generated `id` and `accountNumber`). `400 Bad Request` if validation fails.

**Side effect:** Publishes `APPLICANT_PROFILE_CREATED` to `audit-events` Kafka topic.

---

#### `GET /api/applicants/{id}`
Returns the applicant profile for the given internal DB `id`.

**Response:** `200 OK` with `Applicant` JSON. `404 Not Found` if not found.

---

#### `PUT /api/applicants/{id}`
Updates an existing applicant profile. Same validation rules as `POST /register`.

**Response:** `200 OK` with updated `Applicant` JSON. `400` or `404` as appropriate.

**Side effect:** Publishes `APPLICANT_PROFILE_UPDATED` to `audit-events`.

---

### 2.2 Benefit Programs — `/api/programs`

All `POST /apply` endpoints follow the same lifecycle:

1. Link the applicant object from DB (by `applicant.id`)
2. Set `submissionDate = now()` and `status = PENDING`
3. Set `programType` from the concrete class name
4. **Fire Drools rules** (see §3)
5. Save to PostgreSQL
6. Publish `APPLICATION_SUBMITTED` to `program-events` Kafka topic
7. Publish `APPLICATION_SUBMITTED` to `audit-events` Kafka topic

---

#### `POST /api/programs/food/apply`
Apply for Food Assistance.

**Additional fields beyond base:**
```json
{
  "applicant": { "id": 1 },
  "householdSize": 3,
  "reportedMonthlyIncome": 2500.00,
  "hadPriorBenefitDenial": false,
  "receivesOtherAidPrograms": false,
  "hasDependentChildren": true
}
```

---

#### `POST /api/programs/health/apply`
Apply for Health Care.

**Additional fields:**
```json
{
  "applicant": { "id": 1 },
  "hasPreExistingConditions": true,
  "employmentStatus": "EMPLOYED",
  "gender": "FEMALE",
  "pregnant": false,
  "minorInHousehold": false,
  "hasDisability": false,
  "veteran": false
}
```

---

#### `POST /api/programs/travel/apply`
Apply for Student Travel Support.

**Additional fields:**
```json
{
  "applicant": { "id": 1 },
  "schoolName": "State University",
  "studentId": "SU-12345",
  "enrollmentDate": "2023-09-01",
  "major": "Computer Science",
  "fullTimeStudent": true
}
```

---

#### `POST /api/programs/tech-subsidy/apply`
Apply for Empire State Tech Subsidy.

**Additional fields:**
```json
{
  "applicant": { "id": 1 },
  "techOccupation": "Software Engineer",
  "githubUrl": "https://github.com/example"
}
```

---

#### `GET /api/programs/applicant/{applicantId}`
Returns all program applications for a given applicant (by their internal ID).

**Response:** `200 OK` with `List<ProgramApplication>`.

---

#### `GET /api/programs/all`
Returns all program applications across all applicants. Used by the Worker Portal program queue.

**Response:** `200 OK` with `List<ProgramApplication>`.

---

#### `POST /api/programs/{id}/approve`
Worker manually approves an application. Sets `status = APPROVED`, `flagReason = "Manually approved by Worker"`.

**Side effects:** Publishes `APPLICATION_APPROVED_MANUAL` to both `manual-review-events` and `program-events`; publishes to `audit-events`.

---

#### `POST /api/programs/{id}/reject?reason={reason}`
Worker manually rejects an application. `reason` is a required query parameter.

**Side effects:** Publishes `APPLICATION_REJECTED_MANUAL` to both `manual-review-events` and `program-events`; publishes to `audit-events`.

---

#### `GET /api/programs/{id}/notice`
Generates and returns a PDF decision notice for a program application.

**Response:** `200 OK` with `Content-Type: application/pdf`, `Content-Disposition: attachment; filename=notice_{id}.pdf`.

---

### 2.3 License — `/api/license`

#### `POST /api/license/apply`
Accepts a `LegacyLicenseRequest` DTO (frontend format) and processes a license application through Drools.

**Request body:**
```json
{
  "applicantName": "Jane Doe",
  "ssn": "123-45-6789",
  "claimedAge": 22,
  "quizScore": 2,
  "quizTotal": 3,
  "gameScore": 1800,
  "gameDurationSeconds": 45,
  "gamePassed": true
}
```

**Internally:**
- Constructs an `Applicant` (name, SSN, approximate DOB from `claimedAge`)
- Calls `GovDataService.getRecordBySSN(ssn)` to get `officialAge`
- Runs Drools rules against `LicenseApplication`
- Saves and returns the result

---

#### `GET /api/license/flagged`
Returns license applications with non-APPROVED status. Used by Worker Portal.

---

#### `GET /api/license/all`
Returns all license applications.

---

#### `GET /api/license/{id}/notice`
Generates and returns a PDF decision notice for a license application.

---

### 2.4 Chat — `/api/chat`

#### `POST /api/chat/room/open`
Opens or resumes a client chat room (scoped to `accountId`).

**Request body:**
```json
{ "accountId": "ACC-ABC12345", "applicantName": "Jane Doe" }
```

**Response:** `ChatRoomSummary` with `roomId`, `status`, `assignedWorker`, etc.

**Side effect:** Publishes `CHAT_REQUESTED` to `audit-events`.

---

#### `GET /api/chat/rooms?waitingOnly=false&workerName=`
Returns all chat rooms. Pass `waitingOnly=true` to filter to unassigned rooms.

---

#### `POST /api/chat/room/{roomId}/join`
Assigns a worker to a waiting chat room. Sends a system notice via WebSocket.

**Request body:**
```json
{ "workerName": "Alice Worker" }
```

**Side effect:** Publishes `CHAT_JOINED` to `audit-events`.

---

#### `POST /api/chat/room/{roomId}/close`
Closes an active chat room. Sends a system notice via WebSocket.

**Request body:**
```json
{ "workerName": "Alice Worker" }
```

**Side effect:** Publishes `CHAT_CLOSED` to `audit-events`.

---

#### `GET /api/chat/history?roomId={roomId}&limit=100`
Returns chat message history for a room (most recent `limit` messages).

---

#### `POST /api/chat/send`
Sends a chat message via the REST→Kafka→WebSocket bridge.

**Request body (`ChatMessagePayload`):**
```json
{
  "roomId": "room-ACC-ABC12345",
  "senderName": "Jane Doe",
  "senderRole": "CLIENT",
  "content": "Hello, I have a question.",
  "attachmentData": null,
  "attachmentName": null,
  "attachmentType": null
}
```

---

#### `GET /api/chat/attachment/{messageId}`
Downloads a file attachment from a chat message.

---

### 2.5 Audit Logs — `/api/audit`

#### `GET /api/audit/logs?accountNumber=ACC-ABC12345&limit=100`
Searches MongoDB audit log. If `accountNumber` is omitted, returns the most recent `limit` records (max 300).

---

### 2.6 Rules Metadata — `/api/rules`

#### `GET /api/rules/flow`
Returns structured JSON describing each program's rule steps — used by the Worker Portal Rules Flow Viewer.

**Response shape:**
```json
{
  "engineHook": {
    "entryPoint": "ProgramController.processApplication() and LicenseService.processApplication()",
    "executionSnippet": "KieSession session = kieContainer.newKieSession(); session.insert(application); session.fireAllRules();",
    "timing": "Rules execute after request validation and applicant linking, before saving to DB."
  },
  "flows": [
    {
      "programType": "LICENSE",
      "fileName": "license-rules.drl",
      "steps": [
        {
          "ruleName": "License - Flag identity mismatch",
          "conditionSummary": "submitted age != official age",
          "outcomeStatus": "PENDING_REVIEW",
          "outcomeSummary": "Worker must review identity mismatch."
        }
      ]
    }
  ]
}
```

---

#### `GET /api/rules/files`
Returns the raw DRL file names and full source content for each rule file. Used by the Worker Portal to display the actual rule source code.

---

### 2.7 User / Auth — `/api/user` and `/api/auth`

#### `GET /api/user/me`
Returns the authenticated user's profile if logged in via Google OAuth2.

**Response (authenticated):**
```json
{
  "authenticated": true,
  "name": "Jane Doe",
  "email": "jane@gmail.com",
  "picture": "https://...",
  "givenName": "Jane",
  "familyName": "Doe",
  "role": "APPLICANT"
}
```

**Response (not authenticated):**
```json
{ "authenticated": false }
```

> Note: `role` is hardcoded to `"APPLICANT"` for all Google OAuth2 users in this demo.

---

#### `POST /api/auth/logout`
Invalidates the server-side session, clears the `JSESSIONID` cookie, and returns `200 OK`.

---

## 3. Drools Rule Engine — Internals & Rule Authoring

### 3.1 How Drools is loaded

`DroolsConfig.java` creates a `KieContainer` bean on startup. It scans the classpath for `.drl` files under `src/main/resources/rules/`. All `.drl` files in that directory are compiled into a single `KieBase` named `defaultKieBase`.

```java
// Simplified — actual config uses KieServices.Factory.get()
KieServices ks = KieServices.Factory.get();
KieContainer kieContainer = ks.getKieClasspathContainer();
```

### 3.2 Session lifecycle per request

Every application submission creates a **fresh, stateful session**:

```java
KieSession kieSession = kieContainer.newKieSession();  // new session per request
kieSession.insert(app);                                 // insert the application object
kieSession.fireAllRules();                              // run ALL rules until no more can fire
kieSession.dispose();                                   // release memory
```

This means:
- Rules from ALL `.drl` files are available in every session
- Rules are evaluated against the inserted object
- A rule fires only when its `when` clause is satisfied AND the object has not already been updated by a prior rule
- Because rules call `update($app)`, subsequent rules re-evaluate against the updated object

### 3.3 Rule evaluation order

Drools uses the **Rete algorithm** for pattern matching. Within a session, the order of rule evaluation is determined by:

1. **Salience** (explicit priority) — not currently set, so defaults to `0` for all rules
2. **Agenda conflict resolution** — when salience is equal, the default strategy is `depth-first` (most recently inserted or updated facts fire first)
3. **`update($app)`** — after a rule fires and calls `update($app)`, it re-enters the agenda with the new state; subsequent rules see the updated `status` value

**Critical pattern:** Every rule checks `status == ApplicationStatus.PENDING` as its first condition. This ensures only one rule can "win" — once a rule fires and sets `status` to anything other than `PENDING`, no other rule will match (because they all require `status == PENDING`).

The only exception is rules with a fallback condition of `status == ApplicationStatus.PENDING` with no other filtering conditions (e.g., `"Health - Ineligible fallback"` and `"Travel - Ineligible fallback"`). These act as `else` branches.

### 3.4 DRL syntax primer

```drools
package rules                                    // must match all DRL files in the same session

import com.example.dmv.model.FoodAssistanceApplication;
import com.example.dmv.model.ApplicationStatus;

rule "Food - Eligible"                           // unique rule name (string)
    when
        $app : FoodAssistanceApplication(        // pattern: match an object of this type
            status == ApplicationStatus.PENDING, // AND all these conditions are true
            householdSize > 0,
            reportedMonthlyIncome != null,
            reportedMonthlyIncome <= (2200 + (householdSize - 1) * 550)
        )
    then
        // RHS: Java code that executes when the rule fires
        $app.setStatus(ApplicationStatus.APPROVED);
        $app.setFlagReason("Household size and monthly income are within threshold.");
        update($app);                            // notify engine that $app has changed
end
```

### 3.5 ApplicationStatus values

| Status | Meaning |
|---|---|
| `PENDING` | Initial state — rules haven't run yet |
| `APPROVED` | Eligibility confirmed by rules or manual approval |
| `REJECTED_UNDERAGE` | Rejected (name is legacy — used for all rejections) |
| `PENDING_REVIEW` | Flagged for manual worker review |
| `ADDITIONAL_INFO_REQUIRED` | Incomplete data; applicant must resubmit |

### 3.6 Tracing which rule fired

The `flagReason` field is set by every rule's `then` block with a human-readable explanation. To trace rule execution:

**Method 1 — Worker Portal UI:**
Open the Worker Portal → Program Queue → click any application → view the `flagReason` field in the detail modal.

**Method 2 — Worker Portal Rules Flow Viewer:**
Worker Portal → Rules tab → click a program → see the flow steps with which rule would match given the conditions.

**Method 3 — Direct SQL:**
```sql
SELECT id, program_type, status, flag_reason, submission_date
FROM program_application
ORDER BY submission_date DESC
LIMIT 20;
```

**Method 4 — Audit API:**
```
GET /api/audit/logs?accountNumber=ACC-XXXXXXXX
```
Returns all events for that account, including the `details` field which contains the `flagReason` at the time of submission.

---

### 3.7 Rule Authoring Guide — Writing a New Rule

This section explains how to translate a business policy requirement into a working Drools rule, following the exact conventions used throughout this codebase. You do not need to be a Java developer to understand and propose rules — only to implement them.

#### Step 1 — Write the rule in plain English first

Before touching code, write the rule as a plain-English policy statement. This becomes documentation and also guides the DRL structure directly.

**Example policy requirement from a policy analyst:**
> "If an applicant previously had a benefit denied AND they also currently receive other government aid programs AND their reported monthly income is $3,000 or more, route the application to a back office worker for manual review."

---

#### Step 2 — Identify the named outcome

Every rule produces exactly one outcome. Choose from:

| Outcome | When to use |
|---|---|
| `APPROVED` | Applicant meets all criteria — no human review needed |
| `REJECTED_UNDERAGE` | Applicant does not meet eligibility — no path to approval without a change in circumstance |
| `PENDING_REVIEW` | Data is present but raises a flag — a human must make the final call |
| `ADDITIONAL_INFO_REQUIRED` | Required data is missing — send the applicant back to complete their form |

For the example above, the outcome is `PENDING_REVIEW`.

---

#### Step 3 — Write the flagReason message

The `flagReason` is the most important part for back office teams. Write it so a non-technical reviewer immediately understands:
- What triggered the flag
- What data values mattered
- What they should do next (implied by the status)

**Poor flagReason:** `"Rule 7 triggered."`

**Good flagReason:** `"Prior denial + other aid + income >= 3000 triggers manual review."`

---

#### Step 4 — Write the DRL rule

Map the plain-English conditions to DRL syntax:

```drools
package rules

import com.example.dmv.model.FoodAssistanceApplication;
import com.example.dmv.model.ApplicationStatus;

// Rule name: descriptive, includes program prefix
rule "Food - Added by Antigravity - Prior denial plus other aid"
    when
        // Pattern: match the application object, ALL conditions must be true
        $app : FoodAssistanceApplication(
            status == ApplicationStatus.PENDING,        // ALWAYS first — prevents double-firing
            hadPriorBenefitDenial == true,              // condition from policy
            receivesOtherAidPrograms == true,           // condition from policy
            reportedMonthlyIncome != null,              // null-guard before comparison
            reportedMonthlyIncome >= 3000               // threshold from policy
        )
    then
        // Outcome: set status and write the human-readable reason
        $app.setStatus(ApplicationStatus.PENDING_REVIEW);
        $app.setFlagReason("[Added by Antigravity demo rule] Prior denial + other aid + income >= 3000 triggers manual review.");
        update($app);   // ALWAYS required — tells the engine the object changed
end
```

---

#### Step 5 — Place the rule in the right file and restart

Add the rule to the appropriate `.drl` file in `backend/src/main/resources/rules/`. The engine picks up all `.drl` files in that directory automatically.

| Program | DRL file |
|---|---|
| Food Assistance | `food-rules.drl` |
| Health Care | `health-rules.drl` |
| Student Travel | `travel-rules.drl` |
| Driver's License | `license-rules.drl` |
| Tech Subsidy | `TechGrantRules.drl` |

Restart the backend. Submit a test application that matches your new rule's conditions. The Worker Portal will show the new `flagReason` in the application detail view.

---

#### Rule Authoring Checklist

- [ ] Rule name is unique and includes the program prefix (e.g. `"Food - ..."`)
- [ ] First condition is always `status == ApplicationStatus.PENDING`
- [ ] All fields are null-guarded before comparison (e.g. `income != null, income >= 3000`)
- [ ] `flagReason` is written in plain English for a non-technical reviewer
- [ ] `update($app)` is called in the `then` block
- [ ] The new rule does not conflict with an existing rule that would fire first
- [ ] A fallback rule (`status == PENDING` only) exists to catch unmatched cases

---

## 4. Rule Breakdown by Program

### 4.1 Food Assistance (`food-rules.drl`)

Rules are evaluated in this effective order (each requires `status == PENDING`):

| Priority | Rule Name | `when` Condition | `then` Outcome | `flagReason` |
|---|---|---|---|---|
| 1 | Food - Missing required data | `householdSize <= 0 OR reportedMonthlyIncome == null` | `ADDITIONAL_INFO_REQUIRED` | "Household size and income are required for eligibility." |
| 2 | Food - Added by Antigravity - Prior denial plus other aid | `hadPriorBenefitDenial == true AND receivesOtherAidPrograms == true AND reportedMonthlyIncome >= 3000` | `PENDING_REVIEW` | "[Added by Antigravity demo rule] Prior denial + other aid + income >= 3000 triggers manual review." |
| 3 | Food - Suspicious profile | `hadPriorBenefitDenial == true AND reportedMonthlyIncome >= 4500` | `PENDING_REVIEW` | "Prior denial plus high reported income requires worker review." |
| 4 | Food - Eligible | `householdSize > 0 AND reportedMonthlyIncome <= (2200 + (householdSize - 1) * 550)` | `APPROVED` | "Household size and monthly income are within threshold." |
| 5 | Food - Income too high | `householdSize > 0 AND reportedMonthlyIncome > (2200 + (householdSize - 1) * 550)` | `REJECTED_UNDERAGE` | "Reported monthly income exceeds current household threshold." |

**Income threshold formula:** `$2,200 + ($550 × (householdSize − 1))`

| Household Size | Monthly Income Threshold |
|---|---|
| 1 | $2,200 |
| 2 | $2,750 |
| 3 | $3,300 |
| 4 | $3,850 |
| N | $2,200 + ($550 × (N − 1)) |

---

### 4.2 Health Care (`health-rules.drl`)

| Priority | Rule Name | `when` Condition | `then` Outcome |
|---|---|---|---|
| 1 | Health - Conflicting pregnancy data | `pregnant == true AND gender.toUpperCase() == "MALE"` | `PENDING_REVIEW` |
| 2 | Health - Eligible by priority condition | Any of: pregnant / hasDisability / veteran / age ≥ 65 / monthlyIncome ≤ 3500 / (minorInHousehold AND monthlyIncome ≤ 4500) | `APPROVED` |
| 3 | Health - Additional income verification | `monthlyIncome > 4500 AND hasPreExistingConditions == true` | `PENDING_REVIEW` |
| 4 | Health - Ineligible fallback | `status == PENDING` (no other conditions — catches all remaining) | `REJECTED_UNDERAGE` |

> **Note on rule order:** Rule 1 fires before Rule 2 because `update($app)` causes re-evaluation. After Rule 1 fires and sets `status = PENDING_REVIEW`, Rule 2's `status == PENDING` check fails, so it does not override.

---

### 4.3 Student Travel Support (`travel-rules.drl`)

| Priority | Rule Name | `when` Condition | `then` Outcome |
|---|---|---|---|
| 1 | Travel - Missing enrollment evidence | `schoolName == null/blank OR studentId == null/blank OR enrollmentDate == null` | `ADDITIONAL_INFO_REQUIRED` |
| 2 | Travel - Enrollment date out of range | `enrollmentDate` is in the future OR older than 6 years | `PENDING_REVIEW` |
| 3 | Travel - Eligible | `applicant.isStudent == true AND fullTimeStudent == true AND applicant.age <= 30 AND schoolName.length > 1 AND studentId.length > 3 AND enrollmentDate != null` | `APPROVED` |
| 4 | Travel - Ineligible fallback | `status == PENDING` (catches all remaining) | `REJECTED_UNDERAGE` |

---

### 4.4 Driver's License (`license-rules.drl`)

| Priority | Rule Name | `when` Condition | `then` Outcome |
|---|---|---|---|
| 1 | License - Flag identity mismatch | `age != officialAge` (claimed vs. GovData lookup) | `PENDING_REVIEW` |
| 2 | License - Knowledge test below threshold | `quizTotal > 0 AND (quizScore * 100 / quizTotal) < 67` | `PENDING_REVIEW` |
| 3 | License - Driving mini test failed | `gamePassed == false` | `ADDITIONAL_INFO_REQUIRED` |
| 4 | License - Underage | `officialAge < 18` | `REJECTED_UNDERAGE` |
| 5 | License - Approve | `officialAge >= 18 AND gamePassed == true AND (quizScore * 100 / quizTotal) >= 67` | `APPROVED` |

> `officialAge` is fetched from `GovDataService` (SSN-based lookup), not the self-reported age. The rules compare the two to detect identity mismatches.

---

### 4.5 Empire State Tech Subsidy (`TechGrantRules.drl`)

| Priority | Rule Name | `when` Condition | `then` Outcome |
|---|---|---|---|
| 1 | TechSubsidy - Eligible | `applicant.state.toUpperCase() == "NY" AND techOccupation contains "developer", "engineer", or "founder"` | `APPROVED` |
| 2 | TechSubsidy - Not a resident of NY state | `applicant == null OR applicant.state != "NY"` | `REJECTED_UNDERAGE` |
| 3 | TechSubsidy - Unqualified Tech Occupation | `state == "NY" AND techOccupation does NOT contain qualifying keywords` | `REJECTED_UNDERAGE` |

> Rules 2 and 3 are mutually exclusive based on state. Rule 1 fires first if both state and occupation match.

---

## 5. Back Office Guide — Reading the Rules Flow

This section is written for **Back Office (BO) workers and supervisors** who use the Worker Portal to review flagged applications. No technical knowledge required.

---

### 5.1 How a BO Worker Reads a Flagged Application

When an application lands in your queue, the system has already made a preliminary decision. Your job is to understand *why* the system routed it to you and decide whether to approve, reject, or request more information.

**In the Worker Portal:**

1. Open **Program Queue** in the left navigation
2. Filter by status: `PENDING_REVIEW` or `ADDITIONAL_INFO_REQUIRED`
3. Click any application row to open the detail modal
4. Read the **Decision Reason** field — this is the exact rule message that fired
5. Use the table below to find that message and see the recommended action

**For the visual decision tree:**

1. Click **Rules Flow** in the left navigation
2. Select the program (Food, Health, Travel, License, Tech)
3. Each card shows one rule step — read the **Condition** column to understand what the system checked
4. The highlighted card is the step that matched this application

---

### 5.2 Decision Outcome Reference

| Outcome Displayed | What it Means to BO | Who Acts Next |
|---|---|---|
| **APPROVED** | System confirmed eligibility — all rules passed | No action needed — applicant receives approval PDF |
| **PENDING REVIEW** | Data raised a flag — system cannot auto-decide | BO worker reviews and manually approves or rejects |
| **ADDITIONAL INFO REQUIRED** | Required data is missing or failed | Applicant is contacted to resubmit with complete information |
| **REJECTED** | Applicant does not meet current program criteria | BO worker confirms or overrides — a supervisor can approve manually |

---

### 5.3 Food Assistance — Decision Tree

```
Application submitted
        │
        ▼
┌───────────────────────────────────────────────────────┐
│  RULE 1: Is household size > 0 AND income provided?   │
└───────────────────────────────────────────────────────┘
        │ NO                              │ YES
        ▼                                 ▼
ADDITIONAL INFO REQUIRED    ┌─────────────────────────────────────────────┐
(missing data)              │ RULE 2: Prior denial + other aid + income   │
                            │         >= $3,000?                          │
                            └─────────────────────────────────────────────┘
                                    │ YES                        │ NO
                                    ▼                            ▼
                              PENDING REVIEW        ┌────────────────────────────────┐
                              (manual flag)         │ RULE 3: Prior denial + income  │
                                                    │         >= $4,500?             │
                                                    └────────────────────────────────┘
                                                            │ YES           │ NO
                                                            ▼               ▼
                                                      PENDING REVIEW   ┌────────────────────┐
                                                      (suspicious)     │ RULE 4: Income <=  │
                                                                       │ household threshold│
                                                                       └────────────────────┘
                                                                           │ YES      │ NO
                                                                           ▼          ▼
                                                                       APPROVED   REJECTED
```

**Food Assistance — Flag Reason Lookup**

| Decision Reason (flagReason) | Rule That Fired | BO Action |
|---|---|---|
| "Household size and income are required for eligibility." | Rule 1 — Missing data | Contact applicant; ask them to resubmit with household size and monthly income |
| "[Added by Antigravity demo rule] Prior denial + other aid + income >= 3000 triggers manual review." | Rule 2 — Suspicious combo | Review prior denial history; verify that the other aid programs are legitimate; approve if documentation checks out |
| "Prior denial plus high reported income requires worker review." | Rule 3 — Suspicious income | Request income documentation (pay stubs, tax return); approve only if income is verified below threshold |
| "Household size and monthly income are within threshold." | Rule 4 — Eligible | Auto-approved; no action needed |
| "Reported monthly income exceeds current household threshold." | Rule 5 — Over income | Confirm income figure with applicant; if correct, reject; if incorrect, ask for correction |

---

### 5.4 Health Care — Decision Tree

```
Application submitted
        │
        ▼
┌─────────────────────────────────────────────────┐
│  RULE 1: Is "pregnant" selected AND gender=Male?│
└─────────────────────────────────────────────────┘
        │ YES                          │ NO
        ▼                              ▼
PENDING REVIEW           ┌──────────────────────────────────────────────┐
(data conflict)          │  RULE 2: Meets any priority condition?       │
                         │  - Pregnant                                  │
                         │  - Has disability                            │
                         │  - Veteran                                   │
                         │  - Age >= 65                                 │
                         │  - Income <= $3,500                          │
                         │  - Minor in household AND income <= $4,500   │
                         └──────────────────────────────────────────────┘
                                  │ YES                    │ NO
                                  ▼                        ▼
                              APPROVED        ┌────────────────────────────────┐
                                              │ RULE 3: Income > $4,500 AND   │
                                              │ has pre-existing conditions?  │
                                              └────────────────────────────────┘
                                                       │ YES           │ NO
                                                       ▼               ▼
                                                PENDING REVIEW      REJECTED
                                                (income/risk)
```

**Health Care — Flag Reason Lookup**

| Decision Reason (flagReason) | Rule That Fired | BO Action |
|---|---|---|
| "Pregnancy selection conflicts with submitted gender and needs manual verification." | Rule 1 — Data conflict | Contact applicant to clarify; correct gender or pregnancy selection; approve if valid explanation provided |
| "Applicant matched at least one priority health coverage condition." | Rule 2 — Priority eligible | Auto-approved; no action needed |
| "Income and risk indicators require extra verification for this program." | Rule 3 — Income + conditions | Request income documentation AND medical records/doctor's note confirming pre-existing condition |
| "Applicant did not meet current health care benefit criteria." | Rule 4 — Fallback rejected | Review manually if applicant appeals; a supervisor can approve manually if circumstances warrant |

---

### 5.5 Student Travel Support — Decision Tree

```
Application submitted
        │
        ▼
┌────────────────────────────────────────────────────┐
│  RULE 1: Is school name, student ID, OR enrollment │
│          date missing?                              │
└────────────────────────────────────────────────────┘
        │ YES                              │ NO
        ▼                                  ▼
ADDITIONAL INFO REQUIRED    ┌──────────────────────────────────────────┐
(missing enrollment data)   │ RULE 2: Is enrollment date in the future │
                            │ OR older than 6 years?                   │
                            └──────────────────────────────────────────┘
                                    │ YES                     │ NO
                                    ▼                         ▼
                              PENDING REVIEW      ┌──────────────────────────────┐
                              (date anomaly)      │ RULE 3: Is applicant a full- │
                                                  │ time student AND age <= 30?  │
                                                  └──────────────────────────────┘
                                                         │ YES        │ NO
                                                         ▼            ▼
                                                     APPROVED      REJECTED
```

**Student Travel — Flag Reason Lookup**

| Decision Reason (flagReason) | Rule That Fired | BO Action |
|---|---|---|
| "School name, student ID, and enrollment date are required." | Rule 1 — Missing data | Contact applicant; request official enrollment letter with all three fields |
| "Enrollment date needs manual verification." | Rule 2 — Date anomaly | Verify the enrollment date against official transcripts or enrollment letter; if date is legitimate, approve manually |
| "Student travel criteria satisfied for enrollment, status, and age." | Rule 3 — Eligible | Auto-approved; no action needed |
| "Student travel criteria not fully met." | Rule 4 — Fallback rejected | Check if applicant is registered as a student in their profile; check if they marked "full-time student"; age must be 30 or under |

---

### 5.6 Driver's License — Decision Tree

```
Application submitted
(SSN lookup → officialAge from GovData)
        │
        ▼
┌─────────────────────────────────────────────────┐
│  RULE 1: Does claimed age != official age?      │
└─────────────────────────────────────────────────┘
        │ YES                          │ NO
        ▼                              ▼
PENDING REVIEW           ┌──────────────────────────────────────┐
(identity mismatch)      │  RULE 2: Quiz score < 67%?           │
                         └──────────────────────────────────────┘
                                  │ YES              │ NO
                                  ▼                  ▼
                            PENDING REVIEW  ┌────────────────────────┐
                            (low score)     │  RULE 3: Driving game  │
                                            │  not passed?           │
                                            └────────────────────────┘
                                                  │ YES       │ NO
                                                  ▼           ▼
                                        ADDITIONAL INFO  ┌────────────────┐
                                        REQUIRED (retest)│  RULE 4:       │
                                                         │  officialAge   │
                                                         │  < 18?         │
                                                         └────────────────┘
                                                              │ YES    │ NO
                                                              ▼        ▼
                                                          REJECTED  APPROVED
```

**Driver's License — Flag Reason Lookup**

| Decision Reason (flagReason) | Rule That Fired | BO Action |
|---|---|---|
| "Identity mismatch detected between submitted profile and official records." | Rule 1 — Age mismatch | Request government-issued photo ID; compare DOB on ID against GovData record; approve if ID matches official record |
| "Knowledge test score was below passing threshold (67%)." | Rule 2 — Quiz failed | Inform applicant they must retake the knowledge test; minimum passing score is 2 out of 3 (67%) |
| "Mini driving course test did not meet passing criteria. Retest required." | Rule 3 — Game failed | Applicant must complete the driving mini-test again; only then can a new application be submitted |
| "Official age is below minimum driving license eligibility." | Rule 4 — Underage | Reject application; applicant must be 18+ based on official government records |
| "Identity, age, quiz, and driving test all passed." | Rule 5 — All pass | Auto-approved; no action needed |

---

### 5.7 Empire State Tech Subsidy — Decision Tree

```
Application submitted
        │
        ▼
┌──────────────────────────────────────────────────────┐
│  RULE 1: Is applicant a NY State resident AND does   │
│  occupation contain "Developer", "Engineer",         │
│  or "Founder"?                                       │
└──────────────────────────────────────────────────────┘
        │ BOTH YES                          │ EITHER NO
        ▼                                   ▼
    APPROVED              ┌────────────────────────────────────┐
                          │  RULE 2: Is applicant NOT a        │
                          │  NY State resident?                │
                          └────────────────────────────────────┘
                                  │ YES                │ NO (is NY resident)
                                  ▼                    ▼
                              REJECTED          ┌──────────────────────────────┐
                              (not NY)          │  RULE 3: Occupation does NOT │
                                                │  match qualifying keywords?  │
                                                └──────────────────────────────┘
                                                         │
                                                         ▼
                                                     REJECTED
                                                     (occupation)
```

**Tech Subsidy — Flag Reason Lookup**

| Decision Reason (flagReason) | Rule That Fired | BO Action |
|---|---|---|
| "Applicant meets all Tech Subsidy criteria (NY State Resident and qualified Tech Occupation)." | Rule 1 — Eligible | Auto-approved; no action needed |
| "Must be a resident of New York state." | Rule 2 — Not NY resident | Verify address on file; if applicant has recently moved to NY, ask for utility bill or lease agreement and resubmit |
| "Occupation must contain 'Developer', 'Engineer', or 'Founder'." | Rule 3 — Occupation mismatch | Ask applicant to resubmit with a more specific job title; titles like "Software Engineer", "Full Stack Developer", or "Co-Founder" are accepted |

---

### 5.8 Quick Diagnostic — Any Application in 3 Steps

When a BO worker receives an unknown flagged application, follow this script:

**Step 1 — Read the status label**
- `PENDING_REVIEW` → human judgment required
- `ADDITIONAL_INFO_REQUIRED` → send applicant back to fix their form
- `REJECTED` → confirm the rejection or escalate to supervisor

**Step 2 — Read the Decision Reason (flagReason)**
Look up the exact text in the tables above (§5.3–§5.7). Each entry tells you exactly which rule fired and what to do.

**Step 3 — Use the Rules Flow Viewer to verify**
Worker Portal → Rules tab → select the program → each step card shows you the condition that was checked. The step that matches the application's data is the rule that fired.

If you believe the rule outcome was incorrect for the applicant's actual situation, a supervisor can use the **Manual Approve** or **Manual Reject** buttons to override the system's decision. Every manual override is recorded in the Audit Log with the worker's name and timestamp.

---

## 6. Kafka Topics & Message Schemas

### 6.1 Topic: `program-events`

**Produced by:** `ProgramEventPublisher`

**Triggers:**
- `APPLICATION_SUBMITTED` — every program application submission
- `APPLICATION_APPROVED_MANUAL` — worker manual approval
- `APPLICATION_REJECTED_MANUAL` — worker manual rejection

**Message schema (`ProgramEvent`):**
```json
{
  "eventType": "APPLICATION_SUBMITTED",
  "applicationId": 42,
  "applicantId": 7,
  "accountNumber": "ACC-ABC12345",
  "applicantName": "Jane Doe",
  "programType": "FOODASSISTANCE",
  "status": "APPROVED",
  "reason": "Household size and monthly income are within threshold.",
  "source": "PROGRAM_API",
  "occurredAt": "2025-06-01T14:23:00"
}
```

**Message key:** `accountNumber` (or `programType` if account not available)

---

### 6.2 Topic: `manual-review-events`

**Produced by:** `ProgramEventPublisher.publishManualDecision()`

**Triggers:** Worker approve/reject actions only.

**Message schema:** Same as `ProgramEvent` above, with `eventType` being `APPLICATION_APPROVED_MANUAL` or `APPLICATION_REJECTED_MANUAL`.

> Events are also duplicated to `program-events` for a complete event log there.

---

### 6.3 Topic: `audit-events`

**Produced by:** `AuditEventService.publish()`

**Triggers:** Every significant action: profile creation/update, application submission, manual decisions, chat open/join/close.

**Message schema (`AuditEvent`):**
```json
{
  "eventType": "APPLICATION_SUBMITTED",
  "accountNumber": "ACC-ABC12345",
  "applicantName": "Jane Doe",
  "actor": "Applicant",
  "actorRole": "CLIENT",
  "programType": "FOODASSISTANCE",
  "applicationId": 42,
  "roomId": null,
  "status": "APPROVED",
  "outcome": "APPROVED",
  "details": "Household size and monthly income are within threshold.",
  "source": "PROGRAM_API",
  "occurredAt": "2025-06-01T14:23:00"
}
```

**Consumed by:** `AuditEventService` (`@KafkaListener`) which writes records to MongoDB `audit_logs` collection.

**Fallback:** If Kafka is unavailable when publishing, `AuditEventService` writes directly to MongoDB (no data loss for audit records).

---

### 6.4 Topic: `chat-events`

**Produced by:** `ChatMessagingService`

**Triggers:** Every chat message sent through `POST /api/chat/send` or via WebSocket.

**Message schema (`ChatMessageEvent`):**
```json
{
  "roomId": "room-ACC-ABC12345",
  "senderName": "Jane Doe",
  "senderRole": "CLIENT",
  "content": "Hello, I need help with my application.",
  "timestamp": "2025-06-01T14:30:00",
  "system": false
}
```

**Consumed by:** `ChatKafkaConsumer` which persists to `chat_message` table and broadcasts to WebSocket topic `/topic/{roomId}`.

---

## 7. Database Schema

### 7.1 PostgreSQL Tables

Spring Boot + Hibernate manages schema via `spring.jpa.hibernate.ddl-auto`. The inheritance strategy for program applications is `InheritanceType.JOINED` — each subclass gets its own table with a foreign key to `program_application`.

---

#### Table: `applicant`

| Column | Type | Notes |
|---|---|---|
| `id` | `BIGINT` (PK, auto) | Internal ID |
| `account_number` | `VARCHAR` (unique) | `ACC-{8-char UUID}`, generated at registration |
| `first_name` | `VARCHAR` | Required |
| `last_name` | `VARCHAR` | Required |
| `dob` | `DATE` | Required |
| `address` | `VARCHAR` | Required |
| `state` | `VARCHAR` | Two-letter state code |
| `zip_code` | `VARCHAR` | `12345` or `12345-6789` |
| `country` | `VARCHAR` | e.g. `"US"` |
| `ssn` | `VARCHAR` | Format: `XXX-XX-XXXX` |
| `monthly_income` | `DOUBLE PRECISION` | >= 0 |
| `is_student` | `BOOLEAN` | |

---

#### Table: `program_application` (base / parent)

| Column | Type | Notes |
|---|---|---|
| `id` | `BIGINT` (PK, auto) | Shared with subclass tables |
| `applicant_id` | `BIGINT` (FK → `applicant.id`) | |
| `status` | `VARCHAR` | See `ApplicationStatus` enum |
| `flag_reason` | `VARCHAR` | Set by Drools or manual action |
| `submission_date` | `TIMESTAMP` | Set at submission time |
| `program_type` | `VARCHAR` | `FOODASSISTANCE`, `HEALTHCARE`, `TRAVELSUPPORT`, `TECHSUBSIDY`, `LICENSE` |

---

#### Table: `food_assistance_application`

| Column | Type | Notes |
|---|---|---|
| `id` | `BIGINT` (PK/FK → `program_application.id`) | |
| `household_size` | `INTEGER` | |
| `reported_monthly_income` | `DOUBLE PRECISION` | |
| `had_prior_benefit_denial` | `BOOLEAN` | |
| `receives_other_aid_programs` | `BOOLEAN` | |
| `has_dependent_children` | `BOOLEAN` | |

---

#### Table: `health_care_application`

| Column | Type | Notes |
|---|---|---|
| `id` | `BIGINT` (PK/FK) | |
| `has_pre_existing_conditions` | `BOOLEAN` | |
| `employment_status` | `VARCHAR` | `EMPLOYED`, `UNEMPLOYED`, `RETIRED` |
| `gender` | `VARCHAR` | Used in pregnancy conflict rule |
| `pregnant` | `BOOLEAN` | |
| `minor_in_household` | `BOOLEAN` | |
| `has_disability` | `BOOLEAN` | |
| `veteran` | `BOOLEAN` | |

---

#### Table: `travel_support_application`

| Column | Type | Notes |
|---|---|---|
| `id` | `BIGINT` (PK/FK) | |
| `school_name` | `VARCHAR` | |
| `enrollment_date` | `DATE` | |
| `student_id` | `VARCHAR` | |
| `major` | `VARCHAR` | |
| `full_time_student` | `BOOLEAN` | |

---

#### Table: `tech_subsidy_application`

| Column | Type | Notes |
|---|---|---|
| `id` | `BIGINT` (PK/FK) | |
| `github_url` | `VARCHAR` | |
| `tech_occupation` | `VARCHAR` | Checked for developer/engineer/founder |

---

#### Table: `license_application`

| Column | Type | Notes |
|---|---|---|
| `id` | `BIGINT` (PK/FK) | |
| `official_age` | `INTEGER` | From GovData lookup, not self-reported |
| `vision_score` | `VARCHAR` | From GovData lookup |
| `quiz_score` | `INTEGER` | Correct answers |
| `quiz_total` | `INTEGER` | Total questions |
| `game_score` | `INTEGER` | Points from driving mini-game |
| `game_duration_seconds` | `INTEGER` | Time taken in game |
| `game_passed` | `BOOLEAN` | Set by frontend game engine |

---

#### Table: `chat_room`

Stores active and historical chat rooms.

| Column | Type | Notes |
|---|---|---|
| `id` | `BIGINT` (PK, auto) | |
| `room_id` | `VARCHAR` (unique) | e.g. `room-ACC-ABC12345` |
| `applicant_account_id` | `VARCHAR` | |
| `applicant_name` | `VARCHAR` | |
| `assigned_worker` | `VARCHAR` | Null until a worker joins |
| `status` | `VARCHAR` | `WAITING`, `ACTIVE`, `CLOSED` |
| `created_at` | `TIMESTAMP` | |
| `updated_at` | `TIMESTAMP` | |

---

#### Table: `chat_message`

Stores all chat messages (including system notices).

| Column | Type | Notes |
|---|---|---|
| `id` | `BIGINT` (PK, auto) | |
| `room_id` | `VARCHAR` | |
| `sender_name` | `VARCHAR` | |
| `sender_role` | `VARCHAR` | `CLIENT`, `WORKER`, `SYSTEM` |
| `content` | `TEXT` | Message text |
| `attachment_data` | `BYTEA` | Binary attachment (nullable) |
| `attachment_name` | `VARCHAR` | Original file name |
| `attachment_type` | `VARCHAR` | MIME type |
| `sent_at` | `TIMESTAMP` | |
| `system` | `BOOLEAN` | True for system-generated notices |

---

### 7.2 MongoDB Collection: `audit_logs`

Indexes are on `eventType`, `accountNumber`, and `occurredAt`.

| Field | Type | Notes |
|---|---|---|
| `_id` | `ObjectId` | Auto-generated by MongoDB |
| `eventType` | `String` | e.g. `APPLICATION_SUBMITTED` |
| `accountNumber` | `String` | Indexed — searchable in Worker Portal |
| `applicantName` | `String` | |
| `actor` | `String` | Who performed the action |
| `actorRole` | `String` | `CLIENT`, `WORKER`, `SYSTEM` |
| `programType` | `String` | |
| `applicationId` | `Long` | PostgreSQL application ID |
| `roomId` | `String` | Chat room ID (for chat events) |
| `status` | `String` | Status at the time of the event |
| `outcome` | `String` | Same as status (for reporting clarity) |
| `details` | `String` | Human-readable description / flagReason |
| `source` | `String` | Origin system (e.g. `PROGRAM_API`, `WORKER_PORTAL`) |
| `occurredAt` | `Date` | When the event happened (from the service) |
| `storedAt` | `Date` | When MongoDB persisted it |

---

## 8. Authentication & Security Model

### 8.1 Spring Security configuration

File: [SecurityConfig.java](backend/src/main/java/com/example/dmv/config/SecurityConfig.java)

```
CSRF:       Disabled (demo mode — not production-safe)
All /api/**: permitAll (no authentication required server-side)
OAuth2:     Google login → redirects to /client/dashboard on success
Logout:     POST /api/auth/logout → invalidates session, deletes JSESSIONID
CORS:       Only http://localhost:4200 is allowed (credentials allowed)
```

> **Important:** `permitAll` on all API endpoints means the backend does **not** enforce authentication on REST calls. Authorization is enforced at the Angular frontend level (route guards, login state). This is intentional for a demo — a production system must add `@PreAuthorize` or method-level security.

### 8.2 Google OAuth2 flow

1. User clicks "Login with Google" on the Client Portal login page
2. Angular redirects to `http://localhost:8080/oauth2/authorization/google`
3. Spring Security redirects to Google's authorization endpoint
4. User authenticates with Google
5. Google redirects back to `http://localhost:8080/login/oauth2/code/google`
6. Spring Security validates the token and creates a server-side session (JSESSIONID cookie)
7. Spring redirects the browser to `http://localhost:4200/client/dashboard`
8. Angular's `AuthService` calls `GET /api/user/me` to get the user's profile and role
9. `UserController` returns the authenticated `OAuth2User` attributes plus `role: "APPLICANT"`

**Required Google Cloud Console configuration:**
- Authorized redirect URI: `http://localhost:8080/login/oauth2/code/google`
- Credentials: Client ID and Client Secret → set in `.env` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`

### 8.3 Local demo login (Worker Portal)

The worker login does **not** use OAuth2. Credentials are checked client-side in `AuthService` against a hardcoded list — no server-side credential storage. This is intentional for a demo.

**Demo credentials (intentionally public for demo purposes):**

| Portal | Username | Password | Displays as |
|---|---|---|---|
| Worker | `supervisor1` | `super1234` | Supervisor One |
| Worker | `supervisor2` | `super5678` | Supervisor Two |
| Client | any name (e.g. `Jane Doe`) | `1234` | The name you type |

Defined in [auth.service.ts](frontend/src/app/services/auth.service.ts) — the `workerSupervisorAccounts` array for workers; client login accepts any username with password `1234`.

### 8.4 Session model

| Aspect | Detail |
|---|---|
| Session type | HTTP session (Spring Session) |
| Session cookie | `JSESSIONID` |
| Logout | `POST /api/auth/logout` invalidates session |
| Role storage | Angular `AuthService` signal (`role: 'REVIEWER' \| 'APPLICANT'`) |
| Persistence across page reload | Checked via `GET /api/user/me` on `AppComponent.ngOnInit()` |

---

## 9. WebSocket / STOMP Chat Architecture

File: [WebSocketConfig.java](backend/src/main/java/com/example/dmv/config/WebSocketConfig.java)

### 9.1 Configuration

| Setting | Value |
|---|---|
| WebSocket endpoint | `/modern-serve-ws` (SockJS fallback enabled) |
| In-memory broker prefix | `/topic` |
| Application destination prefix | `/app` |

### 9.2 Chat message flow

```
Client browser
  │
  │  1. POST /api/chat/send  (REST, not WebSocket)
  ▼
ChatController.sendMessage()
  │
  │  2. chatMessagingService.handleIncomingMessage()
  ▼
ChatMessagingService
  │
  │  3. Publish to Kafka topic: "chat-events"
  ▼
Apache Kafka
  │
  │  4. @KafkaListener in ChatKafkaConsumer
  ▼
ChatKafkaConsumer
  │  5a. Persist to chat_message table (PostgreSQL)
  │  5b. messagingTemplate.convertAndSend("/topic/{roomId}", chatMessageEvent)
  ▼
Spring STOMP Broker
  │
  │  6. Push to all WebSocket subscribers of /topic/{roomId}
  ▼
Browser (both client and worker windows subscribed to the same roomId)
```

### 9.3 Frontend subscription pattern

```typescript
// Angular service subscribes when entering a chat room
this.stompClient.subscribe(`/topic/${roomId}`, (message) => {
  const event: ChatMessageEvent = JSON.parse(message.body);
  this.messages.push(event);
});
```

### 9.4 System notices

When a worker joins or closes a room, the backend calls `chatMessagingService.publishSystemNotice(roomId, text)` directly, bypassing Kafka and writing to the broker. These messages have `senderRole = "SYSTEM"` and `system = true`.

---

## 10. PDF Generation

File: [PdfService.java](backend/src/main/java/com/example/dmv/service/PdfService.java)

**Library:** OpenPDF (fork of iText 4)

**Triggered by:**
- `GET /api/programs/{id}/notice`
- `GET /api/license/{id}/notice`

**Content generated for each notice:**
- Header: program name, date, application ID
- Applicant details: name, account number, DOB
- Decision: status in large text
- Flag reason / explanation: the `flagReason` field from Drools
- Footer: "This is an official government notice generated by PublicConnect."

The PDF is returned as `application/pdf` with `Content-Disposition: attachment`, which triggers browser download.

---

## 11. GovData Mock Service

File: [GovDataService.java](backend/src/main/java/com/example/dmv/service/GovDataService.java)

Simulates a government database lookup by SSN suffix. Results are cached with Spring's `@Cacheable("records")` (Caffeine in-memory cache, configured in `CacheConfig.java`).

| SSN Suffix | Official Age | Vision Status | Use Case |
|---|---|---|---|
| Ends with `0000` | 25 | PASS | Normal adult applicant |
| Ends with `9999` | 16 | PASS | Underage — triggers `REJECTED_UNDERAGE` |
| Any other suffix | 21 | PASS | Default adult applicant |

**How identity mismatch is triggered:**
The `claimedAge` field in `LegacyLicenseRequest` is compared against the `officialAge` returned by `GovDataService`. If they differ, the `"License - Flag identity mismatch"` rule fires.

**Example:**
- SSN `123-45-9999` → officialAge = 16
- If user claims age 22 → `16 != 22` → `PENDING_REVIEW`
- If user claims age 16 → `16 == 16` → passes mismatch rule, but then `"License - Underage"` fires → `REJECTED_UNDERAGE`

---

## 12. How to Extend the System

### 12.1 Add a new benefit program

**Step 1 — Create a model class:**
```java
// backend/src/main/java/com/example/dmv/model/HousingApplication.java
@Entity
public class HousingApplication extends ProgramApplication {
    private Double requestedMonthlySubsidy;
    private Integer numberOfRooms;
    // + getters/setters
}
```

**Step 2 — Create a JPA repository:**
```java
public interface HousingApplicationRepository
    extends JpaRepository<HousingApplication, Long> {}
```

**Step 3 — Add an endpoint in `ProgramController.java`:**
```java
@PostMapping("/housing/apply")
public ResponseEntity<HousingApplication> applyHousing(@RequestBody HousingApplication app) {
    return ResponseEntity.ok((HousingApplication) processApplication(app));
}
```

**Step 4 — Write a DRL file:**
```
// backend/src/main/resources/rules/housing-rules.drl
package rules

import com.example.dmv.model.HousingApplication;
import com.example.dmv.model.ApplicationStatus;

rule "Housing - Eligible"
    when
        $app : HousingApplication(
            status == ApplicationStatus.PENDING,
            applicant.monthlyIncome != null,
            applicant.monthlyIncome <= 3000
        )
    then
        $app.setStatus(ApplicationStatus.APPROVED);
        $app.setFlagReason("Income within housing subsidy range.");
        update($app);
end

rule "Housing - Ineligible fallback"
    when
        $app : HousingApplication(status == ApplicationStatus.PENDING)
    then
        $app.setStatus(ApplicationStatus.REJECTED_UNDERAGE);
        $app.setFlagReason("Income too high for housing subsidy.");
        update($app);
end
```

> Drools automatically picks up the new `.drl` file from `classpath:rules/*.drl` on startup — no config change needed.

**Step 5 — Add the program form to the Angular Client Portal.**

---

### 12.2 Modify an existing rule

1. Edit the `.drl` file directly (e.g., [food-rules.drl](backend/src/main/resources/rules/food-rules.drl))
2. Change the threshold or condition in the `when` block
3. Update the `flagReason` message in the `then` block
4. Restart the backend — Drools recompiles on startup

---

### 12.3 Add a new Kafka topic

1. Add a property to `application.properties`:
   ```properties
   app.kafka.topic.housing-events=housing-events
   ```

2. Inject the topic name in the producer service:
   ```java
   @Value("${app.kafka.topic.housing-events:housing-events}")
   private String housingEventsTopic;
   ```

3. Add a `@KafkaListener` in the consumer service:
   ```java
   @KafkaListener(topics = "${app.kafka.topic.housing-events:housing-events}",
                  groupId = "${spring.kafka.consumer.group-id}")
   public void consumeHousingEvent(HousingEvent event) { ... }
   ```

---

### 12.4 Add a new audit event type

All audit events are freeform strings in the `eventType` field. To add a new event type:

1. Call `auditEventService.publish(buildAuditEvent(...))` from any service or controller
2. Set `eventType` to a descriptive string (e.g., `"HOUSING_APPLICATION_SUBMITTED"`)
3. The event is automatically written to MongoDB and searchable via `GET /api/audit/logs`

---

*End of Technical Specification*
