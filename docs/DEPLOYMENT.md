# Deployment & Portability Guide

## Moving from Laptop to Desktop

LIFTER stores all persistent state in two gitignored locations:
1. `./data/lifter.db` — your entire SQLite database
2. `./data/uploads/` — your custom uploaded exercise photos
3. `.env` — your secrets & API keys

To move your setup to your desktop:
1. Clone or `git pull` the repository on your desktop.
2. Copy `.env` and the entire `./data/` folder from your laptop to the desktop project root.
3. Run:
   ```bash
   npm install
   npm run build
   npm run start
   ```

No PostgreSQL server or cloud account is required!

---

## HTTPS on iPhone via Tailscale Serve (Recommended for Home Hosting)

iOS Safari requires **HTTPS** for live camera barcode scanning and full PWA install behavior.

1. Install **Tailscale** on your desktop PC and your iPhone (free personal tier, sign into the same account).
2. On your desktop, start LIFTER on port `3000` (`npm run start` or `docker compose up -d`).
3. Run:
   ```bash
   tailscale serve --bg 3000
   ```
4. Tailscale prints a private HTTPS URL like `https://desktop.your-tailnet.ts.net`.
5. Open that URL in Safari on your iPhone → **Share → Add to Home Screen**.
6. Use that same HTTPS URL in your **Apple Health iOS Shortcut**.

---

## Running with Docker Compose

```bash
cp .env.example .env
# Edit .env with your APP_PASSWORD, SESSION_SECRET, GEMINI_API_KEY, HEALTH_SYNC_TOKEN
docker compose up -d --build
```

Data persists automatically in the bind-mounted `./data` folder.
