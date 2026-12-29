# BriefReady Backend

> **Clarify before you build.** Turn incomplete client project requests into structured, evidence-backed project briefs.

This repository contains the **BriefReady MVP backend** (`backend/`), built with Node.js, Express, TypeScript, MongoDB/Mongoose, and the Google Gemini API (`@google/genai`).

---

## Features

- **Project CRUD & Persistence (MongoDB):** Create, list, read, update, and delete projects (with cascade cleanup of linked analyses and briefs).
- **Evidence-Backed AI Analysis (Gemini):**
  - Extracts requirements across 8 categories: `deliverable`, `feature`, `page`, `constraint`, `deadline`, `client_responsibility`, `developer_responsibility`, and `acceptance_criteria`.
  - Classifies every requirement as **Confirmed**, **Unclear**, or **Missing**.
  - Verifies every evidence quote verbatim against the original request (downgrading unverified `Confirmed`/`Unclear` items to `Missing`, stripping fabricated quotes from `Missing` items).
  - Detects vague/subjective terms (`modern`, `simple`, `fast`, `quickly`, `professional`, `user-friendly`, `ASAP`, `responsive`, `attractive`, etc.).
  - Identifies unresolved decisions ranked by `high`, `medium`, or `low` importance.
  - Generates short, prioritized, deduplicated client clarification questions.
- **Grounded Project Brief, Checklist & Questions:**
  - Generates an editable brief using **Confirmed** requirements only.
  - Marks all unclear items, missing items, unresolved decisions, and empty core sections as `"To be confirmed"`.
  - Generates actionable checklist items strictly from **Confirmed** requirements with completion tracking.
  - Supports editing brief fields, checklist items/completion status, and clarification questions.
- **Security & Validation:**
  - `zod` validation on all request payloads and Gemini JSON outputs.
  - `GEMINI_API_KEY` stays strictly on the server.
  - Prompt-injection delimiter wrapping around untrusted client input.

---

## Project Structure

```text
BriefReady/
├── README.md
└── backend/
    ├── .env.example
    ├── .gitignore
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── server.ts                         # Express app bootstrap, DB startup & error middleware
        ├── config/
        │   ├── db.ts                         # MongoDB/Mongoose connection
        │   └── gemini.ts                     # Lazy singleton GoogleGenAI client & env config
        ├── models/
        │   ├── Project.ts                    # Mongoose Project model
        │   ├── Analysis.ts                   # Mongoose Analysis model
        │   └── Brief.ts                      # Mongoose Brief model
        ├── repositories/
        │   ├── mongoAnalysisRepository.ts    # MongoDB implementation of AnalysisRepository
        │   └── mongoBriefRepository.ts       # MongoDB implementation of BriefRepository
        ├── controllers/
        │   ├── analysisController.ts         # Analyze & get analysis handlers
        │   └── briefController.ts            # Generate, get & update brief handlers
        ├── middleware/
        │   └── validateRequest.ts            # Project ID, analyze & brief update validation
        ├── routes/
        │   ├── projectRoutes.ts              # /api/projects CRUD + requireProject middleware
        │   ├── analysisRoutes.ts             # /api/projects/:id/analyze & /analysis
        │   └── briefRoutes.ts                # /api/projects/:id/brief & /api/briefs/:id
        ├── services/
        │   ├── geminiService.ts              # Gemini API call, timeout & safe error mapping
        │   ├── analysisService.ts            # Analysis pipeline & AnalysisRepository contract
        │   └── briefService.ts               # Deterministic brief/checklist/question builder
        ├── types/
        │   ├── analysis.ts                   # Analysis types, enums & AppError
        │   └── brief.ts                      # Brief, checklist & repository types
        ├── utils/
        │   ├── promptBuilder.ts              # Grounding system prompt & Gemini JSON schema
        │   └── validateAIResponse.ts         # JSON parsing, Zod schema & quote verification
        └── __tests__/
            ├── analysisModule.test.ts        # Analysis unit & HTTP tests
            └── briefModule.test.ts           # Brief, checklist, edit & fallback tests
```

---

## Prerequisites

- **Node.js** `>= 18.0.0`
- **MongoDB** (local instance or MongoDB Atlas connection string)
- **Google Gemini API key** (required for live `/analyze` requests; automated tests run offline)

---

## Setup

1. Install dependencies:

   ```bash
   cd backend
   npm install
   ```

   > **Windows PowerShell note:** If `npm.ps1` is blocked by execution policy, use `npm.cmd` instead of `npm`.

2. Create `backend/.env` from the example template:

   ```powershell
   Copy-Item backend/.env.example backend/.env
   ```

3. Fill in your environment variables in `backend/.env`:

   ```env
   PORT=5000
   NODE_ENV=development
   CORS_ORIGIN=http://localhost:5173

   GEMINI_API_KEY=your_actual_gemini_api_key
   GEMINI_MODEL=gemini-2.5-flash
   GEMINI_TIMEOUT_MS=30000
   GEMINI_MAX_OUTPUT_TOKENS=4096

   MONGODB_URI=mongodb://127.0.0.1:27017/briefready
   ```

---

## Running & Testing

```bash
# Development server with auto-reload
npm --prefix backend run dev

# TypeScript typecheck
npm --prefix backend run typecheck

# Compile to backend/dist/
npm --prefix backend run build

# Run compiled production build
npm --prefix backend start

# Run automated tests (no MongoDB or Gemini key required)
npm --prefix backend test
```

---

## REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Server health and Gemini configuration flag |
| `POST` | `/api/projects` | Create a project (`title`, optional `clientName`, `originalRequest`) |
| `GET` | `/api/projects` | List all projects (newest first) |
| `GET` | `/api/projects/:id` | Get a project by ID |
| `PATCH` | `/api/projects/:id` | Update project fields |
| `DELETE` | `/api/projects/:id` | Delete a project and its linked analysis & brief |
| `POST` | `/api/projects/:id/analyze` | Analyze request (uses body `originalRequest` or falls back to saved `project.originalRequest`) |
| `GET` | `/api/projects/:id/analysis` | Retrieve saved analysis for a project |
| `POST` | `/api/projects/:id/brief` | Generate/regenerate grounded brief, checklist & questions from saved analysis |
| `GET` | `/api/projects/:id/brief` | Retrieve saved brief for a project |
| `PUT` | `/api/briefs/:id` | Update editable brief fields, checklist items/completion, and questions |

---

## Quick Workflow Example (PowerShell)

```powershell
# 1. Create a project
$project = (Invoke-RestMethod -Method Post -Uri "http://localhost:5000/api/projects" `
  -ContentType "application/json" `
  -Body '{"title":"Clothing Brand Website","originalRequest":"Build a modern website ASAP with Home, Shop, and Contact pages. We will supply product photos."}').data

# 2. Analyze the saved project request
Invoke-RestMethod -Method Post -Uri "http://localhost:5000/api/projects/$($project.id)/analyze"

# 3. Generate the project brief, checklist & clarification questions
$brief = (Invoke-RestMethod -Method Post -Uri "http://localhost:5000/api/projects/$($project.id)/brief").data

# 4. Update brief / toggle checklist completion
Invoke-RestMethod -Method Put -Uri "http://localhost:5000/api/briefs/$($brief.id)" `
  -ContentType "application/json" `
  -Body '{"overview":"Updated scope overview"}'
```

---

## Error Responses

All errors use a consistent envelope:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable description."
  }
}
```

| HTTP Status | Error Code | When it occurs |
| :--- | :--- | :--- |
| `400` | `INVALID_PROJECT_ID` / `INVALID_REQUEST_BODY` / `VALIDATION_ERROR` / `INVALID_JSON` | Invalid ID, empty/too short/long input, or malformed JSON |
| `404` | `PROJECT_NOT_FOUND` / `ANALYSIS_NOT_FOUND` / `BRIEF_NOT_FOUND` / `ROUTE_NOT_FOUND` | Requested record or route does not exist |
| `422` | `GEMINI_CONTENT_BLOCKED` | Request blocked by Gemini safety filters |
| `429` | `GEMINI_RATE_LIMITED` | Gemini quota or rate limit exceeded |
| `502` | `INVALID_AI_RESPONSE` / `EMPTY_AI_RESPONSE` / `GEMINI_AUTH_ERROR` / `GEMINI_API_ERROR` | Malformed, empty, schema-invalid, or failed AI response |
| `503` | `GEMINI_NOT_CONFIGURED` | `GEMINI_API_KEY` missing or still set to placeholder |
| `504` | `GEMINI_TIMEOUT` | Gemini request exceeded `GEMINI_TIMEOUT_MS` |
