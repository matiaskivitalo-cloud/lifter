# LIFTER

An **iPhone-first, Titanium Monochrome PWA** for tracking nutrition (full macros, fats, vitamins, minerals, essential amino acids, EU/Nordic NNR 2023 RDIs, Upper Limits, and nutrient ratios), Gemini AI food/label/meal scanning, workouts & progressive overload, weekly muscle volume, daily weight trends, and Apple Health / Garmin watch metrics.

Designed around a single-file portable SQLite database (`./data/lifter.db`) so it runs locally on Windows/macOS/Linux, moves effortlessly from laptop to desktop, and deploys cleanly via Docker.

---

## Features

- **Layout 1: Bento Hub + 5-Tab Bottom Bar** (`Today`, `Food`, `+` Quick Log, `Lift`, `Stats`)
- **Titanium Monochrome Theme** — OLED dark-first (`#0A0A0A`) with crisp light mode toggle
- **Comprehensive Nutrition & NNR 2023 RDIs**
  - Macros, Fiber, Sugars, Sat/Mono/Poly/Trans Fat, **Omega-3**, **Omega-6**, Cholesterol
  - All standard **Vitamins** (A, C, D, E, K, B1–B12, Choline) & **Minerals** (Ca, Fe, Mg, P, K, Na, Zn, Cu, Mn, Se, I)
  - All 9 **Essential Amino Acids**
  - Water, Caffeine, and **Custom Supplements/Nutrients**
  - **Distinct Semantic Highlights**:
    - **Met (≥100% RDI):** Emerald
    - **Low (<75% RDI):** Amber
    - **Upper Limit (UL) Exceeded:** Crimson (displays the exact UL value)
  - **Key Nutrient Ratios**: `Omega-6 : Omega-3`, `Sodium : Potassium`, `Calcium : Magnesium`
- **Flexible Meal Groups** — Create, rename, and delete meal groups per day; saved custom meals; 1-tap `Copy Yesterday`
- **Food Sources & Gemini AI (`@google/genai`)**
  - Local library + **Open Food Facts** (EU barcodes & packaged foods) + **USDA FoodData Central** (whole-food micros & amino acids)
  - **Camera Barcode Scanner** (Local → Open Food Facts → Gemini fallback)
  - **Gemini AI** ingredient auto-fill, nutrition label photo scan, and plated meal photo estimator (always editable before saving)
- **Workouts & Strength Tracking**
  - Pre-loaded **40+ exercise library** with monochrome SVG diagrams + custom exercise photo upload
  - Reusable workout templates & live session logger with adjustable sets
  - Inline **previous session weight & reps**
  - **Mid-workout exercise swap** (replaces an exercise for that session only without modifying your template)
  - Automatic Workout History & **Weekly Muscle Volume** monochrome front/back anatomical heatmap
- **Weight, Apple Health (Garmin) Sync & Analytics**
  - Daily weight log with **7-day moving average**
  - Authenticated webhook (`POST /api/sync/health`) for **iPhone Shortcuts** (bridges Garmin Connect → Apple Health → LIFTER)
  - Graphs for **Strength Progress** (Est. 1RM, Heaviest Set, Total Volume), **Weight + 7d Trend**, **Calories vs. Goal**, and **Adaptive TDEE** vs. watch burn
- **One-Tap Backup** — Export everything as JSON or CSV from Settings

---

## Quick Start (Local)

### Prerequisites
- Node.js 20+ LTS (`node -v`, `npm -v`)

### Setup
```bash
git clone https://github.com/matiaskivitalo-cloud/lifter.git
cd lifter
npm install
cp .env.example .env
```

Edit `.env` to set:
- `APP_PASSWORD` (default: `lifter`)
- `SESSION_SECRET` (random hex string)
- `GEMINI_API_KEY` (optional — from [Google AI Studio](https://aistudio.google.com/))
- `USDA_API_KEY` (`DEMO_KEY` works out of the box)
- `HEALTH_SYNC_TOKEN` (random token for Apple Health iPhone Shortcuts)

Then create & seed the SQLite database and start LIFTER:
```bash
npm run db:push
npm run db:seed
npm run dev
```

Open `http://localhost:3000` (or `http://<your-pc-ip>:3000` on your iPhone over Wi-Fi).

> **Tip for Windows PowerShell:** If `npm` is blocked by execution policy, use `npm.cmd` and `npx.cmd`.

---

## Documentation

- [Apple Health / Garmin iOS Shortcut Setup](docs/APPLE_HEALTH_SHORTCUT.md)
- [Architecture & Calculations](docs/ARCHITECTURE.md)
- [Deployment, Laptop → Desktop Transfer & Tailscale HTTPS](docs/DEPLOYMENT.md)

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start dev server on `0.0.0.0:3000` |
| `npm run build` | Generate Prisma client & build production bundle |
| `npm run start` | Start production server |
| `npm run db:push` | Sync Prisma schema to `./data/lifter.db` |
| `npm run db:seed` | Seed NNR 2023 RDIs, staple foods, exercises & templates (idempotent) |
| `npm test` | Run unit tests (`src/lib/__tests__/*.test.ts`) |

---

## License

[MIT](LICENSE)
