# FlashCheck V2 — Smart Attendance Management System

A full-stack **FlashCheck V2** attendance platform built with **React 19, Vite, TypeScript, Tailwind CSS, Express 5, Socket.IO, Prisma 7, and PostgreSQL**, ready for single-service **Render** cloud demonstration as well as local development.

---

## Architecture

- **Single Render Web Service:** In production (`NODE_ENV=production`), Express serves the API (`/api/*`), Socket.IO (`/socket.io/*`), health checks (`/health`, `/api/health`), and the compiled React SPA (`client/dist`) from the same origin (`0.0.0.0:$PORT`).
- **Database:** Render **PostgreSQL** via Prisma ORM 7 and `@prisma/adapter-pg` (`pg` connection pool with automatic SSL support).
- **Security:** Argon2id password hashing, server-managed HTTP-only session cookies (`SameSite=Lax`, `Secure` over HTTPS), trusted reverse-proxy support (`trust proxy`), restrictive origin CORS, HMAC-SHA256 dynamic QR tokens rotating every 15 seconds, server-side Haversine geofence validation, and append-only audit logging.

```text
Backend/ (Application Root)
├── client/                  # React 19 + TypeScript + Vite + Tailwind CSS + Recharts + @zxing/browser
├── server/                  # Express 5 + TypeScript + Socket.IO + Prisma 7 + pg + Argon2id
│   ├── prisma/
│   │   ├── schema.prisma    # PostgreSQL schema
│   │   └── migrations/      # PostgreSQL SQL migrations
│   └── src/                 # Controllers, services, middleware, sockets, scripts
├── shared/                  # Shared DTOs & constants (@flashcheck/shared)
├── e2e/                     # Playwright end-to-end tests
├── render.yaml              # Render Blueprint (Free Web Service + Free PostgreSQL)
├── .env.example
└── package.json
```

---

## Deploying on Render (Free Tier Compatible)

Repository: `https://github.com/gaureshpatil777-dotcom/FlashCheck2.git` (`main` branch)

### Option A: Render Blueprint (`render.yaml`)

1. Ensure `render.yaml` and `package.json` are at the root of the GitHub repository (if the repository contains a `Backend/` subfolder, use Option B or move `render.yaml` to the repository root with `rootDir: Backend`).
2. In the Render Dashboard, click **New + -> Blueprint** and connect `https://github.com/gaureshpatil777-dotcom/FlashCheck2`.
3. When prompted for `DEMO_SEED_PASSWORD`, enter a strong demonstration password (at least 8 characters). Render automatically generates `SESSION_SECRET` and `QR_SECRET` and provisions a free PostgreSQL database (`flashcheck-v2-db`).
4. Deploy. Render automatically runs:
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm run start:prod` (runs `npx prisma migrate deploy` and starts `node dist/index.js`)
   - **Health Check Path:** `/health`

### Option B: Manual Render Web Service + Render PostgreSQL

1. Create a **Render PostgreSQL** instance (Free plan) and copy its **Internal Database URL**.
2. Create a **Render Web Service** (Free plan, Runtime: `Node`) connected to `main`:
   - **Root Directory:** `.` if `package.json` is at repository root, OR `Backend` if the repository places the app inside `Backend/`.
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm run start:prod`
   - **Health Check Path:** `/health`
3. Add **Environment Variables**:
   - `NODE_ENV=production`
   - `DATABASE_URL=<Render Internal Database URL>`
   - `SESSION_SECRET=<64+ random characters>`
   - `QR_SECRET=<64+ random characters>`
   - `SESSION_TTL_HOURS=12`
   - `QR_ROTATION_SECONDS=15`
   - `SEED_DEMO_ON_STARTUP=true` *(for initial public demonstration seeding; set back to `false` after initial deploy if desired)*
   - `DEMO_SEED_PASSWORD=<your chosen demo password, >= 8 chars>`

### Required Environment Variables

| Variable | Required in Production | Purpose |
| :--- | :--- | :--- |
| `NODE_ENV` | Yes (`production`) | Enables compiled SPA serving, `trust proxy`, secure cookies, and strict secret validation |
| `PORT` | Injected by Render | Port the HTTP + Socket.IO server listens on (defaults to `4000` locally) |
| `DATABASE_URL` | Yes | PostgreSQL connection string (`postgresql://...`) |
| `SESSION_SECRET` | Yes (>= 32 chars) | HMAC key for server-side session token hashing |
| `QR_SECRET` | Yes (>= 32 chars) | HMAC-SHA256 signing key for 15-second rotating QR tokens |
| `CLIENT_URL` | Optional on Render | Comma-separated allowed CORS origins (Render's `RENDER_EXTERNAL_URL` is added automatically) |
| `DATABASE_SSL` | Optional | Automatically enabled for Render / `sslmode=require` / non-local production hosts |
| `SEED_DEMO_ON_STARTUP` | Optional (`false`) | Runs idempotent demo seed on boot without overwriting existing users/data |
| `DEMO_SEED_PASSWORD` | Optional | Password applied when creating new demo accounts during seeding |

---

## Demonstration Accounts

When `npm run db:seed` (or `SEED_DEMO_ON_STARTUP=true`) initializes fresh demo accounts, it creates the following **demonstration accounts** (using `DEMO_SEED_PASSWORD`, or a generated password printed in startup/deploy logs if omitted):

- **Management / Admin:** `ADM-2026-0001` (`admin@flashcheck.local`)
- **Teachers:**
  - `FAC-2026-0108` (`elena.vance@flashcheck.local`) — CS-301, CS-304
  - `FAC-2026-0112` (`rajesh.kulkarni@flashcheck.local`) — CS-302, CS-303, DS-201
  - `FAC-2026-0119` (`maya.deshmukh@flashcheck.local`) — ME-201
- **Students:**
  - `2023CS101` (`aarav.sharma@flashcheck.local`) — CSE-IV Div A
  - `2023CS104` (`diya.patel@flashcheck.local`) — CSE-IV Div A
  - `2023CS115` (`kabir.joshi@flashcheck.local`) — CSE-IV Div A (Low Attendance Alert)
  - `2023DS201` (`liam.oconnor@flashcheck.local`) — DS-IV Div A
  - `2023ME301` (`marcus.holloway@flashcheck.local`) — ME-IV Div A (Low Attendance Alert)

Existing user passwords are never overwritten on repeated runs. Demo records are tagged `isDemo = true` and can be removed safely via `npm run db:reset-demo -- --confirm`.

---

## Render Free-Tier Limitations & Behavior

1. **Cold Starts / Sleep:** Render Free Web Services sleep after ~15 minutes of inactivity; the first request after sleep can take 30–60 seconds to wake up.
2. **Ephemeral Filesystem:** Render Free Web Services do not retain local container disk writes across restarts or redeploys.
   - All core attendance, academic, user, audit, notification, settings, and avatar data are stored in **PostgreSQL** (`User.avatarUrl` persists validated Data URLs directly in the database).
   - CSV reports stream directly to the browser.
   - Database snapshots (**Settings -> PostgreSQL Snapshot Export & Restore**) download directly to your computer as checksummed JSON files and can be re-uploaded to restore.
3. **Free PostgreSQL Storage & Lifespan:** Render's free PostgreSQL tier has storage limits (1 GB) and expires after Render's free database trial window unless upgraded or exported via JSON snapshot.
4. **HTTPS Camera Access:** Deployed Render URLs (`https://<service>.onrender.com`) automatically provide the HTTPS secure context required for mobile/laptop browser camera QR scanning (`@zxing/browser`).

---

## Local Development (PostgreSQL)

Prerequisites: **Node.js `>= 20.19.0` (22 LTS recommended)** and a local **PostgreSQL** instance.

```powershell
Copy-Item .env.example .env
# Edit .env with your local PostgreSQL DATABASE_URL

npm run setup
npm run db:init-admin
npm run db:seed
npm run dev
```

- Frontend Dev Server: `http://localhost:5173`
- Backend API & Socket.IO: `http://127.0.0.1:4000`
- Production local test:
  ```powershell
  npm run build
  $env:NODE_ENV="production"
  npm run start:prod
  ```

### Automated Tests

```powershell
# Server Vitest + Supertest suite (requires accessible PostgreSQL TEST_DATABASE_URL or DATABASE_URL)
# and Client Vitest suite
npm test

# Typecheck & Production Build
npm run typecheck
npm run build

# Playwright E2E (with seeded demo DB & Chromium installed)
npm run test:e2e
```
