# Apple Health / Garmin Watch Sync via iOS Shortcuts

Garmin Connect automatically syncs **Steps**, **Active Energy**, **Resting Energy**, **Sleep**, **Resting Heart Rate**, and **Weight** into **Apple Health** on your iPhone. LIFTER exposes a token-authenticated endpoint so an Apple Shortcuts Automation can push those numbers into LIFTER automatically.

---

## 1. Prerequisites

1. In **Garmin Connect (iPhone)**: enable Apple Health sync (`More → Settings → Connected Apps → Apple Health`).
2. Your LIFTER server must be reachable over **HTTPS** from your iPhone (recommended: **Tailscale Serve**, see [DEPLOYMENT.md](DEPLOYMENT.md)).
3. Open **LIFTER → Settings → Apple Health / Garmin Shortcut Sync** and copy your **Bearer Token** and **Endpoint URL**.

---

## 2. Create the iPhone Shortcut

Open the **Shortcuts** app on your iPhone and create a new shortcut named **`Sync LIFTER Health`**:

1. **Find Health Samples**:
   - Type: `Steps` | Start Date: `is today` | Group by: `Day` (Sum) → Save as variable `Steps`
2. **Find Health Samples**:
   - Type: `Active Energy` (unit `kcal`) | Start Date: `is today` → Save as `ActiveKcal`
3. **Find Health Samples**:
   - Type: `Resting Energy` (unit `kcal`) | Start Date: `is today` → Save as `BasalKcal`
4. **Find Health Samples** *(optional)*:
   - Type: `Resting Heart Rate` | Sort: `Start Date (Latest First)` | Limit: `1` → Save as `RestingHr`
5. **Find Health Samples** *(optional)*:
   - Type: `Weight` (unit `kg`) | Sort: `Start Date (Latest First)` | Limit: `1` → Save as `WeightKg`
6. **Format Date**:
   - Current Date → Custom Format: `yyyy-MM-dd` → Save as `Today`
7. **Get Contents of URL**:
   - URL: `https://<your-lifter-host>/api/sync/health`
   - Method: `POST`
   - Headers:
     - `Authorization`: `Bearer <YOUR_HEALTH_SYNC_TOKEN>`
     - `Content-Type`: `application/json`
   - Request Body (`JSON`):
     ```json
     {
       "date": "[Today]",
       "steps": "[Steps]",
       "activeKcal": "[ActiveKcal]",
       "basalKcal": "[BasalKcal]",
       "restingHr": "[RestingHr]",
       "weightKg": "[WeightKg]"
     }
     ```

> You can omit any optional fields you don't want to send. LIFTER automatically computes `totalKcal = activeKcal + basalKcal` if not provided, and upserts `BodyWeightLog` when `weightKg` is included.

---

## 3. Automate It Daily

In **Shortcuts → Automation → +**:
- Trigger: **Time of Day** (e.g., `21:30` daily) — and/or **When Garmin Connect Closes**
- Select **Run Immediately** (turn off *Ask Before Running*)
- Action: Run **`Sync LIFTER Health`**

---

## 4. Test via `curl`

```bash
curl -X POST "http://localhost:3000/api/sync/health" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "date": "2026-12-23",
    "steps": 10240,
    "activeKcal": 610,
    "basalKcal": 1820,
    "restingHr": 52
  }'
```
