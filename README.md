# LIFTER

An **iPhone-first, Titanium Monochrome PWA** for tracking nutrition (full macros, fats, vitamins, minerals, essential amino acids, EU/Nordic NNR 2023 RDIs, Upper Limits, and nutrient ratios), custom supplements, bilingual EN/FI foods, barcode scanning, Gemini AI food/label/meal estimation, workouts & progressive overload, colored weekly muscle volume, daily weight trends, tracking streaks, and Apple Health / Garmin watch metrics.

Designed around a single-file portable SQLite database (`./data/lifter.db`) and local photo folder (`./data/uploads/`) so it runs cleanly on Docker, Windows, macOS, or Linux and moves effortlessly between machines with zero cloud lock-in.

---

## Features

- **Today Hub & Tracking Streak**
  - Layout 1: Bento Hub + 5-tab bottom bar (`Today`, `Food`, `+` Quick Log, `Lift`, `Stats`)
  - Titanium Monochrome OLED dark mode (`#0A0A0A`) with light mode toggle, `DD MM YYYY` date formatting, and arrowless scrollbars
  - **Tracking Streak Flame** — counts consecutive days with any logged meal, quick log/supplement, weigh-in, or completed workout (grace period through yesterday until today ends)
  - Expandable **Month / Year Green-and-Red Dot Calendar** behind the flame (starts at the month of your first tracked day, jump straight to any day, and shows `Best` streak)
  - 1-tap Hydration, Creatine, and **Custom Supplement** quick-log tiles with Undo
- **Comprehensive Nutrition & NNR 2023 RDIs**
  - Macros, Fiber, Sugars, Sat/Mono/Poly/Trans Fat, **Omega-3**, **Omega-6**, Cholesterol
  - All 14 **Vitamins** (A, C, D, E, K, B1–B12, Choline) & 11 **Minerals** (Ca, Fe, Mg, P, K, Na, Zn, Cu, Mn, Se, I)
  - All 9 **Essential Amino Acids** (Histidine–Valine)
  - Water, Caffeine, and **Custom Supplements/Nutrients**
  - **Distinct Semantic Highlights**:
    - **Met (≥100% RDI):** Emerald
    - **Approaching (75–99% RDI):** Neutral / Mid
    - **Low (<75% RDI):** Sky Blue
    - **Upper Limit (UL) Exceeded:** Crimson (displays exact UL and excess amount)
  - **Key Nutrient Ratios:** `Omega-6 : Omega-3`, `Sodium : Potassium`, `Calcium : Magnesium`
  - **Macro Goal Locking & Auto-Fill** in Settings (lock any combination of Calories, Protein, Carbs, and Fat to auto-balance the rest)
- **Custom Supplements with Micronutrient Payloads**
  - Define per-unit nutrient contributions when creating or editing custom supplements in Settings (e.g., Vitamin D3 capsule → `+50 µg Vitamin D`, ZMA → Magnesium + Zinc + Vitamin B6)
  - Logging a supplement automatically increments daily micronutrient totals, RDI coverage, upper limits, nutrient ratios, and (if set) macro trend charts
- **Meals, Bilingual Food Library, Barcode Scanner & Gemini AI (`@google/genai`)**
  - 5 default meals (`Breakfast`, `Pre-Workout`, `Post-Workout`, `Lunch`, `Dinner`) plus flexible custom groups, Saved Meals, and smart `Copy Yesterday`
  - Clickable meal cards with full **Meal Detail** sheet (foods + inline gram editing + per-meal micronutrient breakdown)
  - **149 seeded bilingual EN/FI foods** with umlaut-insensitive search (e.g., `ruisleipa` matches `Ruisleipä`)
  - **Create Custom Food** with all tracked micronutrients (searchable, collapsible categories, `Salt → Sodium` hint, decimal comma support) and an **in-form camera barcode scanner**
  - **Local-First Barcode Lookup:** Checks your local SQLite `FoodItem` table first (custom scanned barcodes work instantly offline), then queries **S-Kaupat** (`s-kaupat.fi`) and **Open Food Facts** in parallel (parsing Finnish labels, decimal commas, fortified vitamins/minerals, and merging missing fields/serving sizes), then **Gemini AI** or 1-tap **Create Custom Food Manually** with the scanned barcode pre-filled
  - **Nordic Food Composition Search:** Replaces USDA with Norway's official **Matvaretabellen** database (2,121 NNR-aligned Nordic foods with ~40+ macros/micros, cached in memory with FI→EN food search translation) plus **Finland-first Open Food Facts** (`search.openfoodfacts.org`) — no API keys required
  - **iPhone Keyboard-Aware Bottom Nav:** Automatically hides the bottom navigation bar and floating `+` button when modals or the iOS software keyboard are open so nothing blocks **Done** or **Add** actions
  - **Gemini AI** ingredient auto-fill (Fineli / NNR 2023 reference), nutrition label photo scan (preserves scanned barcode), and plated meal photo estimator (always editable before saving)
- **Workouts & Progressive Overload**
  - Pre-loaded **41-exercise library** with theme-adaptive SVG diagrams, search filter, and custom photo uploads
  - Reusable workout templates, live session logger with pre-filled weights from your last same workout, instant set deletion, and **mid-workout exercise swap** (does not alter your template)
  - Editable Workout History with `<` back navigation & **5-tier color-coded anatomical weekly muscle volume heatmap** (front & back)
- **Stats, MacroFactor-Style Graphs & Apple Health (Garmin) Sync**
  - **MacroFactor Style 2 (Target Band + Rolling 7d Trend)** graphs with clean round Y-axis reference lines (e.g., `1500 / 2000 / 2500 / 3000` kcal), bold 1st-of-the-month date markers with vertical month guides, and interactive pointer scrubbing
  - **Stepped Historical Goal Lines** — changing your calorie or step goal only affects dates from that day forward
  - Graphs for **Strength Progress** (Est. 1RM, Heaviest Set, Volume), **Body Weight & 7d Trend**, **Calories vs. Goal**, **Adaptive TDEE**, **Daily Watch Burn**, **Daily Steps**, **Sleep Duration**, and **Resting Heart Rate**
  - Authenticated webhook (`POST /api/sync/health`) for **iPhone Shortcuts** (bridges Garmin Connect → Apple Health → LIFTER)
- **Local-First Privacy, Speed & Backups**
  - SQLite WAL mode with scoped API queries (`?scope=nutrition`), parallelized DB lookups, and debounced search
  - Single-user password login with HMAC-SHA256 session cookies
  - One-tap **JSON** and **CSV** backup export from Settings

---

## Quick Start with Docker (Recommended)

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows / macOS) or Docker Engine + Docker Compose plugin (Linux)

### 1. Clone & Configure `.env`
```bash
git clone https://github.com/matiaskivitalo-cloud/lifter.git
cd lifter
```

Copy the example environment file:

- **macOS / Linux (Bash / Zsh):**
  ```bash
  cp .env.example .env
  ```
- **Windows (PowerShell):**
  ```powershell
  Copy-Item .env.example .env
  ```

Edit `.env` with your password, session secret, and optional API keys (see [Environment Variables](#environment-variables) below).

### 2. Start with Docker Compose
```bash
docker compose up -d --build
```

On startup, the container automatically:
1. Runs `npx prisma db push --skip-generate` to create or migrate `/app/data/lifter.db`
2. Runs idempotent seeding (`npx tsx prisma/seed.ts`) for NNR 2023 RDIs, bilingual foods, exercises, and starter templates
3. Starts Next.js in production mode on `http://localhost:3000`

All persistent state (`lifter.db` and `uploads/`) is bind-mounted to `./data` on your host machine so rebuilding or updating the image never wipes your data.

### Alternative: Standalone `docker build` / `docker run`
- **macOS / Linux:**
  ```bash
  docker build -t lifter .
  docker run -d --name lifter --restart unless-stopped \
    -p 3000:3000 \
    --env-file .env \
    -e DATABASE_URL=file:/app/data/lifter.db \
    -v "$(pwd)/data:/app/data" \
    lifter
  ```
- **Windows (PowerShell):**
  ```powershell
  docker build -t lifter .
  docker run -d --name lifter --restart unless-stopped `
    -p 3000:3000 `
    --env-file .env `
    -e DATABASE_URL=file:/app/data/lifter.db `
    -v "${PWD}/data:/app/data" `
    lifter
  ```

### Common Docker Commands
| Task | Command |
| :--- | :--- |
| View live logs | `docker compose logs -f lifter` |
| Check container status | `docker compose ps` |
| Update after `git pull` | `git pull && docker compose up -d --build` |
| Restart server | `docker compose restart lifter` |
| Stop container (keeps data) | `docker compose down` |
| Health check | `curl http://localhost:3000/api/health` |

---

## Quick Start (Local Node.js)

### Prerequisites
- Node.js 20+ LTS (`node -v`, `npm -v`)

### Setup
```bash
git clone https://github.com/matiaskivitalo-cloud/lifter.git
cd lifter
npm install
cp .env.example .env
```

Push the SQLite schema, seed data, and run LIFTER:
```bash
npm run db:push
npm run db:seed
npm run dev
```

For production mode locally:
```bash
npm run build
npm run start
```

Open `http://localhost:3000` (or `http://<your-pc-ip>:3000` on your local Wi-Fi).

> **Tip for Windows PowerShell:** If `npm` / `npx` scripts are blocked by execution policy, use `npm.cmd` and `npx.cmd`.

---

## iPhone PWA & Camera Barcode Scanning (Tailscale HTTPS)

iOS Safari requires **HTTPS** for live camera barcode scanning and full Add-to-Home-Screen PWA support.

1. Install [Tailscale](https://tailscale.com/) on your host PC and iPhone (free personal tier, same account).
2. With LIFTER running on port `3000`, expose it privately over HTTPS:
   ```bash
   tailscale serve --bg 3000
   ```
3. Open the printed `https://<machine>.<tailnet>.ts.net` URL in Safari on your iPhone → **Share → Add to Home Screen**.
4. Point your **Apple Health / Garmin iOS Shortcut** to that same HTTPS URL.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for full details and laptop → desktop migration steps.

---

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | `file:../data/lifter.db` | SQLite database path (Docker overrides this to `file:/app/data/lifter.db`). |
| `APP_PASSWORD` | `lifter` | Initial login password used to create the password hash on first login. |
| `SESSION_SECRET` | *(change this)* | Secret for HMAC-SHA256 session cookies (`openssl rand -hex 32`). |
| `GEMINI_API_KEY` | `""` | Optional — from [Google AI Studio](https://aistudio.google.com/). Enables AI ingredient lookup, label photo scan, and meal photo estimation. |
| `GEMINI_MODEL` | `gemini-helium` | Gemini model ID used for AI features. |
| `HEALTH_SYNC_TOKEN` | *(change this)* | Bearer token for the Apple Health iOS Shortcut webhook (`POST /api/sync/health`). Can also be regenerated inside **Settings**. |

> **No API keys needed for food databases:** Nordic DB (Matvaretabellen), live S-Kaupat barcode lookup, and Finland-first Open Food Facts all work out of the box with zero configuration.

> **Security:** `.env`, `data/*.db`, and `data/uploads/` are all gitignored — never commit your secrets or personal database.

---

## Backup, Restore & Moving Machines

- **In-app export:** Go to **Settings → Backup & Account** to download JSON or CSV backups anytime.
- **Full machine transfer / backup:** Copy `.env` and the entire `./data/` directory (`lifter.db` + `uploads/`) to the new machine, then start LIFTER with Docker Compose or `npm run build && npm run start`.

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start dev server on `0.0.0.0:3000` |
| `npm run build` | Generate Prisma client & build production bundle |
| `npm run start` | Start production server on `0.0.0.0:3000` |
| `npm run db:push` | Sync Prisma schema to `./data/lifter.db` |
| `npm run db:seed` | Seed NNR 2023 RDIs, 149 bilingual foods, 41 exercises & templates (idempotent) |
| `npm test` | Run unit tests (`src/lib/__tests__/*.test.ts` — 39 tests) |
| `npx tsc --noEmit` | Run TypeScript type check |

---

## Documentation

- [Apple Health / Garmin iOS Shortcut Setup](docs/APPLE_HEALTH_SHORTCUT.md)
- [Architecture & Calculations](docs/ARCHITECTURE.md)
- [Deployment, Laptop → Desktop Transfer & Tailscale HTTPS](docs/DEPLOYMENT.md)

---

## License

[MIT](LICENSE)
