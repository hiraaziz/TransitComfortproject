# TransitComfort (Next.js)

TransitComfort predicts **how uncomfortable a train journey will feel** for a passenger, on a scale
from **0 (no discomfort) to 10 (extreme discomfort)**.

Two models make the prediction: a **fuzzy logic model** and a simple **weighted score**. At the end of the
journey, the passenger gives their real rating, so we can see which model is closer to reality.

This is a research project for the Urban Computing seminar at the University of Fribourg.

## What we built

- A **Next.js web app** (frontend and backend in one project), ported from the original Python/Streamlit app.
- **Participant page (`/`)**: the passenger enters the journey conditions at the start, rates their real
  discomfort at the end, and only then sees the prediction. They don't see it earlier, so it can't
  influence their rating.
- **Researcher page (`/researcher`)**:
  - A model explorer: move sliders and compare both models live. Anyone can use it, and it saves nothing.
  - Study results, protected by a password: accuracy of each model (MAE, RMSE, bias), all journeys, and a
    CSV download.
- **Database**: Supabase (hosted Postgres) stores the journeys, predictions and real ratings.
- **Improvements to the fuzzy model** (compared with the Python version):
  1. **Full 0–10 range.** Before, the fuzzy score could only go from 0.93 to 9.07. It is now stretched so
     the best journey scores 0 and the worst scores 10, like the real ratings.
  2. **Temperature in °C.** Before, passengers rated "temperature discomfort" from 0 to 10. Now they give the
     actual temperature (10–35 °C), and the model decides if that is too cold, comfortable or too hot.

## The input variables

| Variable | What the passenger enters | Range |
|---|---|---|
| Crowding | How crowded the train is | 0 (empty) to 10 (extremely crowded) |
| Noise | How noisy it is | 0 (very quiet) to 10 (extremely noisy) |
| Temperature | Temperature inside the train | 10 to 35 °C |
| Seating | Sitting or standing | seated / standing |
| Duration | Expected journey length | 30 to 60 minutes |

**Output:** predicted discomfort from 0 to 10.

## How the weighted score works

A simple "add it up" model.

1. **Turn every input into a 0–10 number** (0 = no problem, 10 = worst):
   - Crowding and noise are already 0–10.
   - Temperature: 20–23 °C = 0. It goes up to 10 as it gets colder (fully 10 at 14 °C) or hotter
     (fully 10 at 27 °C).
   - Seating: seated = 0, standing = 10.
   - Duration: 30 min = 0, 60 min = 10 (45 min = 5).
2. **Multiply each number by its importance (weight)** and add them up:

| Variable | Weight |
|---|---|
| Crowding | 0.30 |
| Seating | 0.25 |
| Noise | 0.20 |
| Temperature | 0.15 |
| Duration | 0.10 |

The weights add up to 1, so the result is always between 0 and 10. There is also an **equal-weights**
version (0.20 each) for comparison.

**Weakness:** every factor counts separately. It can't tell that "crowded **and** standing **and** a
long trip" is worse than the sum of the parts.

## How the fuzzy logic score works

Fuzzy logic thinks in words like a person does ("quite crowded", "a bit hot"), and it can combine
conditions.

1. **Fuzzify: turn numbers into words, with a degree from 0 to 1.**
   A value can belong partly to two words at once. For example, 25 °C is 0.5 "hot" and 0.33 "comfortable".
   - Crowding, noise: low / medium / high
   - Temperature: cold / comfortable / hot
   - Seating: seated / standing
   - Duration: short / medium / long
2. **Apply the rules.** There are 162 IF-THEN rules, one for every combination. For example:
   *IF crowding is high AND noise is medium AND temperature is hot AND standing AND journey is long
   THEN discomfort is very high.*
   A rule's strength is the **smallest** degree among its conditions (a chain is as strong as its weakest
   link). The rules give extra discomfort when bad things happen together: crowded + standing,
   crowded + noisy, **hot + crowded**, and long journeys in bad conditions.
3. **Combine.** All rules that fire are merged into one shape over the 0–10 discomfort scale.
4. **Defuzzify.** The centre (balance point) of that shape gives one number.
5. **Rescale.** That number is stretched so the best possible journey gives 0 and the worst gives 10.

## Example

A passenger is **standing**, crowding **8**, noise **6**, **25 °C**, **45 minutes**.

**Weighted score = 7.35**

| Variable | 0–10 value | × Weight | = Points |
|---|---|---|---|
| Crowding | 8 | 0.30 | 2.40 |
| Noise | 6 | 0.20 | 1.20 |
| Temperature (25 °C) | 5 | 0.15 | 0.75 |
| Seating (standing) | 10 | 0.25 | 2.50 |
| Duration (45 min) | 5 | 0.10 | 0.50 |
| **Total** | | | **7.35** |

**Fuzzy score = 8.60**

- Crowding 8 → high (1.0). Noise 6 → medium (0.6), high (0.4). 25 °C → hot (0.5), comfortable (0.33).
  Standing (1.0). 45 min → long (0.67), medium (0.33).
- 8 rules fire. The strongest: *high crowding, medium noise, hot, standing, long → very high*,
  with strength min(1, 0.6, 0.5, 1, 0.67) = **0.5**.
- Combining all 8 rules, then taking the centre and rescaling, gives **8.60**.

The fuzzy score is higher because it notices that crowding, standing, heat and a long trip **together**
make the journey much worse.

## Run it locally

1. In Supabase, open **SQL Editor** and run `supabase/schema.sql`. If your database was created before
   9 December 2026, run `supabase/migrations/2026-12-09_temperature_celsius.sql` instead.
2. Copy `.env.example` to `.env.local` and fill in `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (the **secret**
   key, not the publishable one) and `RESEARCHER_PASSWORD`.
3. Run:

```bash
npm install
npm run dev     # open http://localhost:3000
npm test        # run the tests
```

## Deploy on Vercel

Leave **Root Directory** as the repository root and add the same three environment variables (`SUPABASE_URL`,
`SUPABASE_SECRET_KEY`, `RESEARCHER_PASSWORD`). Then redeploy.

## Where the code is

| File | What it does |
|---|---|
| `src/lib/models/weightedModel.ts` | Weighted score |
| `src/lib/models/fuzzyModel.ts` | Fuzzy logic model |
| `src/lib/models/fuzzyRules.ts` | The 162 rules |
| `src/lib/models/thermal.ts` | Temperature: cold / comfortable / hot |
| `src/components/` | The pages people see |
| `src/app/api/` | The backend (saves journeys, checks the password) |
| `supabase/` | Database setup |

**Note:** the Next.js model no longer gives the same scores as the original Python app in the parent folder,
because of the two improvements above. More technical details are in [CLAUDE.md](CLAUDE.md).
