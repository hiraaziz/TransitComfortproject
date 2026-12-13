@AGENTS.md

# TransitComfort (Next.js)

Research web app (Urban Computing seminar, University of Fribourg) that predicts train passengers'
discomfort (0–10) from five journey conditions with two models (a **Mamdani fuzzy logic** model and a
**weighted scoring** baseline), then collects the passenger's real rating so the models can be compared
(MAE). This is a full-stack Next.js port of the original Streamlit/Python app in the parent folder
(`../app.py`, `../researcher_app.py`, `../models/`).

**The Next.js model has since diverged from the Python model** (2026-12-09): temperature is asked in °C
(10–35, terms cold / comfortable / hot) instead of a 0–10 discomfort rating, and the fuzzy centroid is
rescaled so scores span the full 0–10 range. The Python app and `../database/schema.sql` were not changed.

## Tech stack

- **Next.js 16 (App Router)**, React 19, TypeScript (strict). Frontend and backend live in one app:
  pages in `src/app`, backend in Route Handlers under `src/app/api`.
- **Tailwind CSS v4** for styling (no component library; shared UI is in `src/components/ui.tsx`).
- **Supabase** (hosted Postgres) via `@supabase/supabase-js`, used **only on the server** with the secret key.
- **Vitest** for unit tests.
- `cacheComponents: true` is enabled in `next.config.ts` (Next 16 default scaffold).

## Commands

Run from the repository root:

```bash
npm install          # install dependencies
npm run dev          # dev server at http://localhost:3000
npm test             # unit tests (models + analysis)
npm run lint         # ESLint
npm run typecheck    # generate route types, then tsc --noEmit
npm run build        # production build (run before saying a change is done)
npm start            # serve the production build
```

## Local setup

1. Create a Supabase project and run `supabase/schema.sql` in **SQL Editor** (creates the `journeys` table).
2. `cp .env.example .env.local` and fill in:
   - `SUPABASE_URL`: Project Settings → Data API → Project URL (`https://<project-id>.supabase.co`)
   - `SUPABASE_SECRET_KEY`: Project Settings → API Keys → **Secret keys** (`sb_secret_…`), or the legacy
     `service_role` key. The publishable/anon key will **not** work, because RLS is on with no policies.
   - `RESEARCHER_PASSWORD`: password for the study results on `/researcher`. Unset = results locked.
3. `npm install && npm run dev`, then open http://localhost:3000 (participant) and /researcher.

`.env.local` is git-ignored. Never commit real keys, never log them, and never rename them with a
`NEXT_PUBLIC_` prefix (that would ship the secret key to the browser).

## Project structure

```
src/
  app/
    layout.tsx                       Root layout (header/nav, footer)
    page.tsx                         Participant page (wraps <ParticipantFlow/> in <Suspense>)
    researcher/page.tsx              Researcher view: study results (password)
    api/journeys/route.ts            POST   start a journey (computes all predictions server-side)
    api/journeys/[id]/route.ts       GET    journey status / summary
    api/journeys/[id]/complete/route.ts  POST  save the final rating (once only)
    api/researcher/session/route.ts  POST sign in { password } / DELETE sign out
    api/researcher/results/route.ts  GET  all completed journeys + predictions (researcher only)
    api/researcher/journeys/[key]/route.ts  DELETE one entry (researcher only)
  components/
    ParticipantFlow.tsx              Client: start form → in progress → rating → summary
    StudyResults.tsx                 Client: researcher login, MAE/RMSE/bias per model, results table, CSV
    ui.tsx                           Slider, ChoiceGroup, ProgressBar, Metric, Alert, Button, Details
  lib/
    models/                          Pure TypeScript models (run on server and in browser)
      fuzzyMath.ts                   NumPy/scikit-fuzzy-compatible primitives (linspace, trimf, trapmf,
                                     interp, centroid, round4)
      fuzzyRules.ts                  162-rule base + determineConsequent (severity heuristic)
      fuzzyModel.ts                  Membership functions + Mamdani inference (predictFuzzy)
      weightedModel.ts               Weighted / equal-weight baseline, input validation
      explain.ts                     discomfortLabel, participant-facing explanation text
      thermal.ts                     °C range + cold/comfortable/hot curves, thermalDiscomfort (shared)
      models.test.ts                 Model tests
    server/                          Server-only (import "server-only")
      supabase.ts                    Supabase client from env vars
      journeys.ts                    createJourney / getJourney / completeJourney / listJourneys
      researcherAuth.ts              Password gate (RESEARCHER_PASSWORD, httpOnly HMAC cookie)
    analysis.ts                      Model accuracy stats (MAE, RMSE, bias, closest model) + CSV export
    journeyView.ts                   Maps a DB row to what the participant may see
    validation.ts                    Request-body validation for the API routes
    participants.ts                  The 15 fixed participant IDs + parseParticipantId
supabase/schema.sql                  `journeys` table + RLS (fresh installs)
supabase/migrations/                 SQL to run on an existing database, in date order
```

## API

| Method | Path | Body | Responses |
|---|---|---|---|
| POST | `/api/journeys` | `{ participantId: "P01"–"P15", crowding: 0–10, noise: 0–10, temperature: 10–35 (°C), seating: "seated"\|"standing", duration: 30–60 }` (whole numbers) | 201 `{ journeyId }`, 400, 500 |
| GET | `/api/journeys/:id` | n/a | 200 `JourneyView`, 400 invalid id, 404, 500 |
| POST | `/api/journeys/:id/complete` | `{ actualDiscomfort: 0–10 }` | 200 `JourneyView`, 400, 409 not found / already completed, 500 |
| POST | `/api/researcher/session` | `{ password }` | 200 + `tc_researcher` cookie, 401, 503 not configured |
| DELETE | `/api/researcher/session` | n/a | 200 (cookie cleared) |
| GET | `/api/researcher/results` | n/a (cookie) | 200 `{ completed: ResultRow[], inProgressCount }`, 401, 503, 500 |
| DELETE | `/api/researcher/journeys/:key` | n/a (cookie); `key` = `ResultRow.rowKey` | 200, 400, 401, 404, 503, 500 |

`JourneyView` is `{ journeyId, status: "in_progress" }` or
`{ journeyId, status: "completed", summary: { actualDiscomfort, predictedDiscomfort, label, explanation } }`.
Errors are `{ error: string }` with a participant-friendly message; details go to `console.error`.

## Rules that must not be broken

1. **Model numerics.** `fuzzyMath.ts` mirrors NumPy/scikit-fuzzy implementation details (output-universe
   upsampling at cut points, piecewise-linear centroid, half-even rounding to 4 decimals). Don't
   "simplify" it. `CENTROID_MIN`/`CENTROID_MAX` are derived from the output terms, so rescaling stays
   correct if those change. `npm test` must pass.
   **Temperature columns:** new journeys store °C in `temperature_c`; `temperature` holds legacy 0–10
   ratings only (exactly one of the two is set). Legacy rows were scored by the old model.
2. **Predictions stay hidden until the journey is completed.** `GET /api/journeys/:id` must not return
   predictions for an in-progress journey (they would bias the participant's rating). Only
   `toJourneyView` decides what the browser sees.
3. **Predictions are computed on the server** in `POST /api/journeys`; never accept them from the client.
4. **A completed journey is never modified** (`completeJourney` filters on `completed_at is null`). The only
   exception is deletion of a whole entry by the researcher (`DELETE /api/researcher/journeys/:key`).
5. **The Supabase secret key is server-only.** Use `getSupabase()` only from `src/lib/server/*`, which
   imports `server-only`. Client Components talk to the database only through the API routes.
6. The journey id in the URL (`/?journey=<uuid>`) is a **bearer token**: anyone with the link can complete
   that journey. Don't add features that list or expose journey ids.
7. No personal data: participants enter one of 15 fixed IDs (`P01`–`P15`, `src/lib/participants.ts`); the
   last one used is remembered in `localStorage`. The researcher view shows it in full.
8. **Participant data is researcher-only.** `/api/researcher/*` routes must check `isResearcher()` and must
   never return `journey_id`. Rows are identified by `rowKey`, an HMAC of the journey id keyed with
   `RESEARCHER_PASSWORD` (`researcherRowKey`).

## Conventions

- This is Next.js 16: `params`/`searchParams` are Promises; type Route Handler context with the global
  `RouteContext<'/path/[id]'>` helper (types come from `next typegen`/`dev`/`build`). Client components that
  call `useSearchParams` must sit inside `<Suspense>`. When unsure about an API, read
  `node_modules/next/dist/docs/` (see AGENTS.md); don't rely on older Next.js knowledge.
- Keep models pure (no I/O, no React) so they run in tests, Route Handlers and the browser.
- Validation errors from the models are `RangeError`s.
- User-facing copy is kept the same as the original Streamlit app unless asked otherwise.
- Schema changes go into `supabase/schema.sql` and a new file in `supabase/migrations/`.

## Deployment (Vercel)

1. Import the GitHub repo in Vercel and leave **Root Directory** as the repository root (the default).
2. Add environment variables `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `RESEARCHER_PASSWORD` (Production,
   plus Preview if needed).
3. Deploy. Nothing else is needed: the API routes run as Vercel Functions.

On `/researcher`, the study results need `RESEARCHER_PASSWORD`. This is one
shared password (no user accounts). For a larger study, replace it with Supabase Auth or similar.
