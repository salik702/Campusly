# CAMPUSLY — Intelligent Campus Navigation & Student Assistance Platform

CAMPUSLY is a premium AI-powered 3D smart campus navigation platform for the University of South Asia, Cantt Campus, Lahore.

## Features

- **Interactive 3D Campus Explorer** — Orbit, zoom and tap real extruded buildings with a 2D map fallback on any device.
- **Intelligent Navigation System** — GPS-guided walking directions with turn-by-turn steps, landmark photos, step-free routes, and automatic recalculation.
- **AI Campus Companion** — Ask in plain English or Roman Urdu. Powered by Groq on the server, with a built-in offline guide that never invents a route.
- **First-Day Mode** — A guided checklist from the main gate to your classroom, lab, cafeteria and library.
- **Smart Campus Search & Directory** — Search suggestions, recent searches, popular destinations, categorized results.
- **QR-Based Indoor Navigation** — Scan QR checkpoints at building entrances, labs, classrooms and service desks for floor, room and wayfinding instructions.
- **Admin Mapping Console** — Add buildings, destinations, walkway nodes/edges, photos, QR checkpoints with honest evidence status labels (verified/estimated/demo/unverified).
- **Saved Places & Personalization** — Save favorite locations via localStorage.

## Getting Started

### Prerequisites

- Node.js 20 or later
- npm 10 or later

### Installation

```bash
npm install
```

### Environment Variables

Copy `.env.example` to `.env` and fill in your API keys:

```bash
cp .env.example .env
```

Required keys:
- `GROQ_API_KEY` — Groq API key for the AI Campus Companion
- `GROQ_MODEL` — Groq model name (default: llama-3.3-70b-versatile)

Optional:
- `GROK_API_KEY` / `GROK_MODEL` — Alternative AI provider
- `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` — Required to unlock Admin. Use a unique password (8+ characters) and random session secret (32+ characters). Admin sessions are signed, HTTP-only cookies.
- `DATABASE_URL` and `DATABASE_AUTH_TOKEN` — Durable libSQL/Turso storage. If unset, local development uses `data/campus.json`; production saves are disabled until durable storage is configured.

Admin access is intentionally locked until `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` are set in `.env.local`. Generate a session secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`; use a unique admin password of at least 8 characters. Keep both values private and restart the dev server after changing them.

### Durable Campus Storage

For local SQLite-compatible storage, set `DATABASE_URL=file:./data/campus.db`. For hosted Turso, use the database URL and auth token from your database. The app creates its tables automatically and seeds the first record from `data/campus.json`; every admin save keeps the preceding dataset in the database backup table. Keep `data/campus.json` as the source seed and emergency export.

### Prepare Campus Data

```bash
npm run prepare:data   # regenerate data/campus.json
npm run prepare:images # convert Images/ to WebP in public/images/campus/
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Production Build

```bash
npm run build
npm run start
```

### Verification

```bash
npm run verify  # typecheck + lint + test + build
npx playwright install chromium
npm run test:e2e # browser flows; starts a temporary CAMPUSLY dev server on port 3186
```

## Project Structure

```
src/
  app/           # Next.js App Router pages
  components/    # React components
  lib/           # Types, utilities, helpers
data/            # Campus dataset (campus.json)
Images/          # Source campus photographs
public/          # Static assets (WebP images)
scripts/         # Data preparation scripts
```

## License

This project is provided for educational and competition purposes.
