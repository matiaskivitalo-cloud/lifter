# LIFTER Architecture

## Tech Stack
- **Framework:** Next.js 15 (App Router, TypeScript)
- **Styling:** Tailwind CSS v4 + CSS custom properties (`Titanium Monochrome` dark-first + light mode)
- **Database:** SQLite via Prisma ORM 6 (`./data/lifter.db`) — portable single-file storage
- **Uploads:** Local disk storage (`./data/uploads/`) served via `/api/uploads/[filename]`
- **AI:** `@google/genai` Interactions API (`ai.interactions.create` with structured JSON schema & `store: false`)
- **External Food APIs:** Open Food Facts (v2 barcode & text search) + USDA FoodData Central (Foundation/SR Legacy/Branded)
- **Barcode Scanning:** `html5-qrcode` (live camera with manual EAN/UPC input fallback)
- **Auth:** Single-user password login (`scrypt` hash + HMAC-SHA256 signed `httpOnly` cookie); Bearer token auth for `POST /api/sync/health`

## Directory Structure
```text
prisma/
  schema.prisma        # 12+ SQLite models
  seed.ts              # Idempotent NNR 2023 RDIs, staple foods, exercises, templates
public/
  manifest.json        # PWA manifest
  icon-*.svg           # Monochrome app icons
  exercises/*.svg      # Monochrome exercise illustrations
src/
  middleware.ts        # Protects pages & API routes
  lib/
    nutrients.ts       # NNR 2023 catalog, scaling, status rules, ratios
    analytics.ts       # Epley 1RM, 7d moving avg, Adaptive TDEE, weekly muscle volume
    food-apis.ts       # Open Food Facts + USDA FDC integration
    gemini.ts          # Gemini Interactions API (ingredient, label, meal photo)
    auth.ts            # scrypt + HMAC session cookie helpers
    prisma.ts          # Singleton Prisma client
  app/
    page.tsx           # Today — Layout 1 Bento Hub
    food/page.tsx      # Flexible meals, RDI & UL rundown, nutrient ratios, saved meals
    lift/page.tsx      # Templates, weekly muscle heatmap, history, exercise library
    lift/[id]/page.tsx # Live workout logger + mid-workout exercise swap
    stats/page.tsx     # Strength, weight, calories & Adaptive TDEE graphs
    settings/page.tsx  # Goals, RDI/UL editor, custom nutrients, Apple Health setup, export
    login/page.tsx     # Password login
    api/**             # REST API endpoints
```

## Key Domain Rules

### RDI & Upper Limit (UL) Status Colors
Each nutrient evaluates via `getNutrientStatus(amount, rdi, upperLimit)` with strict priority:
1. **`ul_exceeded`** (`amount > upperLimit`) — Crimson (`--status-ul`), displays the exact UL value and excess amount. Always takes priority over low/met.
2. **`met`** (`amount >= 100% RDI`) — Emerald (`--status-ok`).
3. **`approaching`** (`75% <= amount < 100% RDI`) — Neutral Titanium (`--status-mid`).
4. **`low`** (`amount < 75% RDI`) — Amber (`--status-low`).

### Nutrient Ratios
- **Omega-6 : Omega-3** — Optimal `≤ 4.0 : 1`
- **Sodium : Potassium** — Optimal `≤ 0.60 : 1`
- **Calcium : Magnesium** — Optimal `1.5 – 2.5 : 1`

### Adaptive TDEE
When at least 7 logged calorie days and 2+ weigh-ins exist in the selected range:
$$\text{TDEE} = \text{Avg Intake} - \frac{\Delta \text{Weight (kg)} \times 7700}{\text{Span (days)}}$$

### Weekly Muscle Volume
Calculated over the current ISO week (Mon–Sun) from completed workouts:
- Primary muscle receives **`1.0` set** per completed working set.
- Each secondary muscle receives **`0.5` set** per completed working set.

### Mid-Workout Exercise Swap
Swapping an exercise during a live session updates `WorkoutSessionExercise.exerciseId` and preserves `originalExerciseId`. The saved `WorkoutTemplate` is never modified.
