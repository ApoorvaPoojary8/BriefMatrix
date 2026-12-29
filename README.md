# BriefReady — AI Analysis Module

> **Clarify before you build.** Turn incomplete client project requests into structured, evidence-backed project briefs.

This repository currently contains the **AI Analysis backend module** for BriefReady (`server/`), built with Node.js, Express, TypeScript, and the Google Gemini API (`@google/genai`). MongoDB persistence, project CRUD, brief editing, checklist management, authentication, and the frontend are intentionally out of scope for this module and are structured for clean teammate integration.

---

## Features

- Extracts requirements across 8 categories: `deliverable`, `feature`, `page`, `constraint`, `deadline`, `client_responsibility`, `developer_responsibility`, and `acceptance_criteria`.
- Classifies every requirement as:
  - **Confirmed** — Explicitly stated in the original request (requires verbatim `evidenceQuote`).
  - **Unclear** — Mentioned but ambiguous/incomplete (requires verbatim `evidenceQuote` + `clarificationReason`).
  - **Missing** — Important detail omitted from the request (`evidenceQuote` is always `null`).
- Verifies all AI-returned evidence quotes strictly against the original request on the backend:
  - Downgrades unverified `Confirmed`/`Unclear` items to `Missing`.
  - Strips any fabricated quote attached to `Missing` items.
- Detects vague/subjective terms verbatim (e.g., `modern`, `simple`, `fast`, `quickly`, `professional`, `user-friendly`, `ASAP`, `responsive`, `attractive`) and supplements any missed verbatim occurrences.
- Identifies unresolved project decisions (budget, deadline, content ownership, number of pages, target users, assets, technology preferences, acceptance criteria, etc.) ranked by `high`, `medium`, or `low` importance.
- Generates short, prioritized, deduplicated client clarification questions.
- Validates all incoming requests and outgoing Gemini JSON responses with `zod`.
- Keeps `GEMINI_API_KEY` strictly on the server and wraps untrusted client input in delimiter tags to reduce prompt injection risk.

---

## Project Structure

```text
BriefReady/
├── README.md
└── server/
    ├── .env.example
    ├── .gitignore
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── server.ts                         # Express app bootstrap & error middleware
        ├── config/
        │   └── gemini.ts                     # Lazy singleton GoogleGenAI client & env config
        ├── controllers/
        │   └── analysisController.ts         # HTTP handlers for analyze & get analysis
        ├── middleware/
        │   └── validateRequest.ts            # Project ID & originalRequest validation
        ├── routes/
        │   └── analysisRoutes.ts             # /api/projects/:id/analyze & /analysis routes
        ├── services/
        │   ├── geminiService.ts              # Gemini API invocation, timeout & error mapping
        │   └── analysisService.ts            # Analysis pipeline & pluggable AnalysisRepository
        ├── types/
        │   └── analysis.ts                   # TypeScript interfaces, enums & AppError
        ├── utils/
        │   ├── promptBuilder.ts              # Grounding system prompt & Gemini JSON schema
        │   └── validateAIResponse.ts         # JSON parsing, Zod schema & evidence verification
        └── __tests__/
            └── analysisModule.test.ts        # Unit & HTTP integration tests
```

---

## Prerequisites

- **Node.js** `>= 18.0.0` (tested on Node `v24.20.0`)
- **npm**
- A **Google Gemini API key** (required only for live analysis requests; automated tests run offline with mocked Gemini responses)

---

## Setup

1. Install dependencies:

   ```bash
   cd server
   npm install
   ```

   > **Windows PowerShell note:** If `npm.ps1` is blocked by execution policy, use `npm.cmd` instead of `npm` (e.g., `npm.cmd install`).

2. Create your environment file from the template:

   ```bash
   cp .env.example .env
   ```

   On PowerShell:

   ```powershell
   Copy-Item server/.env.example server/.env
   ```

3. Set your Gemini API key in `server/.env`:

   ```env
   PORT=5000
   NODE_ENV=development
   CORS_ORIGIN=http://localhost:5173

   GEMINI_API_KEY=your_actual_gemini_api_key
   GEMINI_MODEL=gemini-2.5-flash
   GEMINI_TIMEOUT_MS=30000
   GEMINI_MAX_OUTPUT_TOKENS=4096
   ```

   > **Security:** Never commit `.env` or expose `GEMINI_API_KEY` to the frontend.

---

## Running & Testing

Run these commands from the repository root (or omit `--prefix server` if inside `server/`):

```bash
# Development server with auto-reload
npm --prefix server run dev

# TypeScript typecheck
npm --prefix server run typecheck

# Compile to server/dist/
npm --prefix server run build

# Run compiled production build
npm --prefix server start

# Run automated unit & HTTP tests (no Gemini API key needed)
npm --prefix server test
```

On Windows PowerShell with restricted script policy, replace `npm` with `npm.cmd`.

---

## API Reference

### `GET /health`

Returns server status and whether `GEMINI_API_KEY` is configured (never reveals the key).

```json
{
  "status": "ok",
  "service": "briefready-analysis-module",
  "geminiConfigured": true
}
```

### `POST /api/projects/:id/analyze`

Analyzes a client's original project request and stores the verified analysis record.

**Path Parameter**
- `:id` — Alphanumeric project identifier, hyphens, or underscores (`1–128` chars; compatible with MongoDB `ObjectId` and UUID).

**Request Body**
```json
{
  "originalRequest": "Build a modern, simple website for our clothing brand ASAP with Home, Shop, and Contact pages. We will supply product photos."
}
```

Validation rules:
- Must be a JSON object with string field `originalRequest`.
- Trimmed length must be between `10` and `20,000` characters.
- Internal text is preserved as-is so evidence quotes stay traceable.

**Success Response (`200 OK`)**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "projectId": "507f1f77bcf86cd799439011",
    "originalRequest": "...",
    "requirements": [
      {
        "id": "req-1",
        "category": "deliverable",
        "title": "Clothing brand website",
        "description": "Build a website for the client clothing brand.",
        "classification": "Confirmed",
        "evidenceQuote": "website for our clothing brand",
        "clarificationReason": null
      }
    ],
    "vagueTerms": [
      {
        "term": "modern",
        "evidenceQuote": "Build a modern, simple website",
        "reason": "Subjective visual style.",
        "suggestedClarification": "Share 2-3 reference websites."
      }
    ],
    "missingDecisions": [
      {
        "topic": "Budget",
        "importance": "high",
        "description": "No budget or range is specified.",
        "impact": "Prevents accurate scope estimation."
      }
    ],
    "clarificationQuestions": [
      {
        "id": "q-1",
        "question": "What is your target launch date?",
        "priority": "high",
        "relatedTo": "Deadline",
        "rationale": "Replaces ASAP with a concrete milestone."
      }
    ],
    "summary": {
      "totalRequirements": 1,
      "confirmedCount": 1,
      "unclearCount": 0,
      "missingCount": 0,
      "vagueTermsCount": 1,
      "missingDecisionsCount": 1,
      "questionsCount": 1,
      "flaggedItemsCount": 2
    },
    "verification": {
      "downgradedRequirements": 0,
      "sanitizedMissingEvidence": 0,
      "removedVagueTerms": 0,
      "supplementedVagueTerms": 0,
      "deduplicatedQuestions": 0,
      "warnings": []
    },
    "metadata": {
      "model": "gemini-2.5-flash",
      "promptVersion": "1.0.0",
      "analysisVersion": 1
    },
    "createdAt": "2026-12-29T11:55:00.000Z",
    "updatedAt": "2026-12-29T11:55:00.000Z"
  }
}
```

### `GET /api/projects/:id/analysis`

Retrieves the latest saved analysis for project `:id`.

- **`200 OK`** — `{ "success": true, "data": <AnalysisRecord> }`
- **`404 Not Found`** — `{ "success": false, "error": { "code": "ANALYSIS_NOT_FOUND", "message": "..." } }`

---

## Error Responses

All errors follow a consistent envelope:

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
| `400` | `INVALID_PROJECT_ID` | Invalid `:id` parameter format |
| `400` | `INVALID_REQUEST_BODY` / `VALIDATION_ERROR` / `INVALID_JSON` | Empty, too short/long, or malformed request body |
| `404` | `ANALYSIS_NOT_FOUND` / `ROUTE_NOT_FOUND` | No saved analysis for `:id`, or unknown endpoint |
| `422` | `GEMINI_CONTENT_BLOCKED` | Request blocked by Gemini safety filters |
| `429` | `GEMINI_RATE_LIMITED` | Gemini quota or rate limit exceeded |
| `502` | `INVALID_AI_RESPONSE` / `EMPTY_AI_RESPONSE` / `GEMINI_AUTH_ERROR` / `GEMINI_API_ERROR` | Malformed, empty, schema-invalid, or failed AI response |
| `503` | `GEMINI_NOT_CONFIGURED` | `GEMINI_API_KEY` missing or still set to placeholder |
| `504` | `GEMINI_TIMEOUT` | Gemini request exceeded `GEMINI_TIMEOUT_MS` |

---

## Quick Manual Test (PowerShell)

```powershell
# Health check
Invoke-RestMethod http://localhost:5000/health

# Analyze a request
Invoke-RestMethod -Method Post `
  -Uri "http://localhost:5000/api/projects/507f1f77bcf86cd799439011/analyze" `
  -ContentType "application/json" `
  -Body '{"originalRequest":"Build a modern, simple website for our clothing brand ASAP with Home, Shop, and Contact pages. We will supply product photos."}'

# Retrieve the saved analysis
Invoke-RestMethod -Method Get `
  -Uri "http://localhost:5000/api/projects/507f1f77bcf86cd799439011/analysis"
```

---

## MongoDB Integration Guide (For Teammate)

Currently `analysisService` uses `InMemoryAnalysisRepository`. To persist analyses in MongoDB Atlas (Mongoose `analyses` collection):

1. Implement the `AnalysisRepository` interface from `server/src/types/analysis.ts`:

   ```ts
   import type { AnalysisRecord, AnalysisRepository } from '../types/analysis';

   export class MongoAnalysisRepository implements AnalysisRepository {
     async save(record: AnalysisRecord): Promise<AnalysisRecord> {
       // Upsert into the `analyses` collection by record.projectId and return AnalysisRecord
     }

     async findByProjectId(projectId: string): Promise<AnalysisRecord | null> {
       // Find latest analysis document by projectId, or return null
     }
   }
   ```

2. Plug it in during server startup in `server/src/server.ts`:

   ```ts
   import { analysisService } from './services/analysisService';
   analysisService.setRepository(new MongoAnalysisRepository());
   ```

No changes to `analysisController.ts`, `analysisRoutes.ts`, `geminiService.ts`, or `validateAIResponse.ts` are required.
