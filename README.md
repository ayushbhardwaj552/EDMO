# EDMO 360 — Full-Stack AI Campaign Planner

**Agentic Admissions & Campaign Intelligence** for **Connected University** (fictional institution).

EDMO 360 is a full-stack, JavaScript-only B2B SaaS application built for planning, generating, validating, approving, and simulating higher-education admissions campaigns with strict server-side compliance and immutable audit governance.

> **Simulation Notice:** All campaign budgets, registrations, ad metrics, and launch actions are simulated for planning and evaluation. No real advertisements are purchased or launched.

---

## Key Features

- **Role-Based Access Control (RBAC):** JWT authentication + bcrypt password hashing. Two roles (`marketing` and `advisor`) enforced on both the React router and Express API middleware (never trusting frontend-supplied roles).
- **Overview Dashboard:** Real-time KPI cards, campaign performance forecast bar chart, channel budget mix donut chart, recent campaign activity, and immutable audit event feed.
- **Campaign Brief Builder:** Multi-section form with inline validation (`react-hook-form` frontend + `Zod` backend) for event type, program, date/time/timezone, audience, registration goal, and paid advertising budget.
- **Recommendation Engine:** Generates 6 tailored channel options (Meta Ads, LinkedIn Ads, Google Search Ads, Retargeting, Organic Social Media, Email Marketing) with live CPR/registration calculations, safe zero-division guards, editable budgets, remaining budget tracker, and backend-validated plan approval.
- **Draft Generation Studio:** Generates assets for every selected channel plus a Landing Page and Registration Form. Supports view, edit, save, regenerate, approve, and reject — all persisted in MongoDB.
- **Unified TextGenerator Architecture:**
  - `GeminiGenerator` (exclusive external AI provider via official `@google/genai` SDK, using `GEMINI_API_KEY` and `GEMINI_MODEL`, with timeout/rate-limit/quota handling and transparent fallback).
  - `TemplateGenerator` (mandatory offline fallback, 100% deterministic, zero API keys required).
- **Server-Side Compliance Engine:**
  - Strict Google Search Ads limits (headline ≤ 30 chars, description ≤ 90 chars).
  - Case-insensitive prohibited claims detection (guaranteed admission, scholarships, employment, salary, academic outcomes).
  - Mandatory email marketing consent checkbox on the registration form.
  - Asset completeness checks before approval.
- **Approval Workflow:** Asset-level states (`Draft`, `Pending Review`, `Approved`, `Rejected`). Editing or regenerating an approved asset automatically resets its approval status.
- **Campaign Launch Simulation:** Requires approved plan, all required assets approved, zero compliance failures, and active email consent. Prevents duplicate launches and displays a confirmation modal + success summary.
- **Immutable Audit Logging:** Backend-generated, Mongoose-protected append-only ledger with search, action/date filters, and pagination.

---

## Screenshots

| Page | Description |
| --- | --- |
| Login | Split-screen SaaS sign-in with demo credential quick-fill |
| Overview Dashboard | KPI cards, Recharts performance & channel mix visualizations |
| Campaign Planner | Brief Builder + interactive 6-channel recommendation matrix |
| Draft Studio | Asset editor with live character counters & compliance errors |
| Approvals & Audit Logs | Compliance queue & immutable governance table |

*(Add screenshots to a `docs/` folder after deploying or running locally.)*

---

## Technology Stack

- **Frontend:** React 18, Vite, JavaScript (JSX), Tailwind CSS, Lucide React, React Router v7, Axios, React Hook Form, Recharts
- **Backend:** Node.js, Express.js (ES Modules), MongoDB, Mongoose, JWT, bcryptjs, Zod, Helmet, CORS, Morgan
- **Testing:** Vitest, Supertest, MongoDB Memory Server (25 automated tests)
- **Deployment:** Vercel (frontend), Render (backend), MongoDB Atlas (database)

---

## Architecture Diagram

```mermaid
flowchart LR
  subgraph Client["Frontend (React + Vite on Vercel)"]
    UI["SaaS Dashboard & Pages"]
    AX["Axios Client (JWT Interceptor)"]
  end

  subgraph Server["Backend (Express ESM on Render)"]
    AUTH["JWT Auth + RBAC Middleware"]
    VAL["Zod Validation"]
    CTRL["Controllers & Routes"]
    REC["Recommendation Engine"]
    COMP["Compliance Engine"]
    TG["TextGenerator Factory"]
    TMPL["TemplateGenerator (Offline)"]
    GEMINI["GeminiGenerator (@google/genai)"]
    AUDIT["Immutable Audit Service"]
  end

  DB[("MongoDB Atlas\n(Mongoose Models)")]

  UI --> AX --> AUTH --> VAL --> CTRL
  CTRL --> REC
  CTRL --> COMP
  CTRL --> TG
  TG --> TMPL
  TG -. primary when configured .-> GEMINI
  CTRL --> AUDIT
  CTRL --> DB
  AUDIT --> DB
```

---

## Database Schema (Mongoose Models)

- **User:** `name`, `email` (unique, indexed), `password` (bcrypt hashed, `select: false`), `role` (`marketing` | `advisor`), `title`, `department`, `isActive`, `lastLoginAt`
- **Campaign:** `title`, `eventType`, `program`, `status`, `totalBudget`, `selectedBudget`, `registrationGoal`, `estimatedRegistrations`, `selectedChannels`, `planApproved`, `launchedAt`, `launchedChannels`, `isSimulated`, `createdBy`, `brief`
- **CampaignBrief:** `campaign` (unique ref), `eventType`, `program`, `title`, `eventDate`, `eventTime`, `timeZone`, `targetAudience`, `registrationGoal`, `totalBudget`, `notes`
- **Recommendation:** `campaign`, `channelKey` (unique per campaign), `channelName`, `isPaid`, `targetAudience`, `objective`, `reason`, `budget`, `cpr`, `estimatedBaseRegistrations`, `estimatedRegistrations`, `budgetSharePercent`, `selected`
- **CampaignAsset:** `campaign`, `channelKey`, `assetType`, `title`, `content`, `status`, `compliancePassed`, `complianceIssues`, `generatorProvider`, `version`, `requiredForLaunch`, `approvedAt/By`, `rejectedAt/By`, `rejectionReason`
- **AuditLog:** `userId`, `userEmail`, `userRole`, `action`, `campaignId`, `assetId`, `metadata`, `timestamp` (immutable — update/delete middleware blocked)

---

## API Documentation

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check |
| `POST` | `/api/auth/login` | Public | Sign in and receive JWT |
| `POST` | `/api/auth/register` | Public | Self-register (always assigns `advisor`) |
| `GET` | `/api/auth/me` | Authenticated | Get current session user |
| `POST` | `/api/campaigns` | Marketing | Create brief + generate recommendations |
| `GET` | `/api/campaigns` | Marketing | List campaigns with filters & asset summaries |
| `GET` | `/api/campaigns/:id` | Marketing | Get campaign, brief, recs, and assets |
| `PUT` | `/api/campaigns/:id` | Marketing | Update campaign brief |
| `DELETE` | `/api/campaigns/:id` | Marketing | Delete non-launched campaign |
| `POST` | `/api/campaigns/:id/recommendations` | Marketing | Regenerate channel recommendations |
| `PUT` | `/api/campaigns/:id/recommendations` | Marketing | Update selections & budgets (validated) |
| `POST` | `/api/campaigns/:id/approve-plan` | Marketing | Approve channel plan |
| `GET` | `/api/campaigns/:id/assets` | Marketing | List campaign assets + status summary |
| `POST` | `/api/campaigns/:id/generate-assets` | Marketing | Generate all assets for approved plan |
| `PUT` | `/api/assets/:id` | Marketing | Edit asset (resets approval) |
| `POST` | `/api/assets/:id/regenerate` | Marketing | Regenerate asset (resets approval) |
| `POST` | `/api/assets/:id/validate` | Marketing | Run compliance check |
| `POST` | `/api/assets/:id/approve` | Marketing | Approve compliant asset |
| `POST` | `/api/assets/:id/reject` | Marketing | Reject asset with reason |
| `POST` | `/api/campaigns/:id/launch` | Marketing | Simulate campaign launch |
| `GET` | `/api/analytics/overview` | Marketing | Overview KPIs & chart series |
| `GET` | `/api/analytics/campaigns` | Marketing | Campaign efficiency breakdown |
| `GET` | `/api/audit-logs` | Marketing | Search/filter/paginate immutable audit logs |
| `GET` | `/api/system/team` | Marketing | Staff directory |
| `GET` | `/api/system/settings` | Authenticated | Institution, generator & compliance settings |

---

## Demo Credentials

| Role | Email | Password | Access |
| --- | --- | --- | --- |
| **Marketing** | `marketing@example.edu` | `Marketing@123` | Full campaign planning, approvals, launch, analytics, audit logs |
| **Admissions Advisor** | `advisor@example.edu` | `Advisor@123` | Blocked from campaign APIs (`403 Forbidden`) and UI pages |

---

## Environment Variables

### Backend (`backend/.env.example`)
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/edmo360
JWT_SECRET=replace-with-a-strong-random-secret-key-min-32-chars
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
# Google Gemini API Integration (falls back to offline TemplateGenerator if unset)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
TEXT_GENERATOR_PROVIDER=auto
```

### Frontend (`frontend/.env.example`)
```env
VITE_API_URL=http://localhost:5000/api
```

---

## Local Setup (5 Commands)

```bash
# 1. Install backend dependencies
cd backend && npm install

# 2. Seed MongoDB (requires local MongoDB or Atlas URI in backend/.env)
npm run seed

# 3. Start backend API (http://localhost:5000)
npm run dev

# 4. In a new terminal, install frontend dependencies
cd frontend && npm install

# 5. Start frontend dev server (http://localhost:5173)
npm run dev
```

---

## Running Automated Tests

The backend test suite uses **Vitest**, **Supertest**, and an in-memory MongoDB instance (**no external DB needed to run tests**):

```bash
cd backend
npm test
```

25 tests verify:
- Unauthorized access (`401`) and Advisor RBAC blocks (`403`) across every planner, asset, analytics, audit, and team endpoint
- Self-registration privilege escalation protection
- Budget overflow, negative budget, and paid-channel zero-CPR rejections
- Google Search Ads 30-char headline & 90-char description limits
- Prohibited promises detection (admission, acceptance, scholarship, employment, salary, `100% job placement`) across ads, landing pages, and `registration_form.fields`
- Registration form email consent enforcement
- Approval reset on asset edit and regenerate, plus plan invalidation & stale-asset cleanup on brief/channel/budget edits
- Launch blocked on pending assets, atomic single-launch concurrency guard (`[200, 409]`), and duplicate launch prevention
- Offline `TemplateGenerator` compliance, `GeminiGenerator` fallback on rate-limit/API/JSON errors (`fallbackUsed: true`), and `AuditLog` immutability

---

## Deployment Instructions

1. **Database (MongoDB Atlas):** Create a free M0 cluster, create a database user, allow network access (`0.0.0.0/0` for Render), and copy the connection string.
2. **Backend (Render):** Connect the repo using the included `render.yaml`. Set `MONGODB_URI`, `CLIENT_URL` (your Vercel URL), and optionally `GEMINI_API_KEY` + `GEMINI_MODEL`.
3. **Frontend (Vercel):** Import the repo with Root Directory set to `frontend`, add `VITE_API_URL=https://<your-render-app>.onrender.com/api`. `frontend/vercel.json` handles SPA rewrites.

---

## Key Engineering Decisions

- **Offline-first TextGenerator:** Decouples campaign logic from external LLM providers via an abstract base class and factory pattern, ensuring reliable execution without API keys.
- **Server-side authority & atomic launch:** Role checks, budget caps, CPR positivity, compliance rules, plan/asset invalidation on brief/channel edits, and approval resets live strictly in Express middleware/controllers. Launch uses an atomic `findOneAndUpdate` guard to prevent concurrent double-launches.
- **Fail-fast production config:** `env.js` throws at startup if `NODE_ENV=production` and `JWT_SECRET` is unset.
- **Transaction-safe fallback:** Automatically detects MongoDB replica-set support for transactions while working smoothly on standalone MongoDB instances.
- **Immutable audit ledger:** Blocks `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, and `deleteMany` at the Mongoose schema layer and exposes only `GET /api/audit-logs`.

---

## Limitations & Future Improvements

- Simulated metrics only (no live Meta/LinkedIn/Google Ads API connectors by design).
- Add email/Slack notifications when assets are rejected or awaiting review.
- Add multi-variant A/B ad copy testing and exportable PDF campaign briefs.
- Add fine-grained institution/tenant scoping for multi-campus deployments.

---

## AI Usage Disclosure

AI coding tools assisted in scaffolding and accelerating development of this project. All application architecture, business rules, compliance checks, security controls, automated tests, and documentation were reviewed and verified.
