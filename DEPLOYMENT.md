# Deployment Guide — WortiqA1 v3

Run **WortiqA1 v3** locally with persistent H2 storage, via Docker Compose with PostgreSQL 16, or on low/free-cost cloud services for a 2–3 friend study group.

> [!IMPORTANT]
> Never commit `.env`, `./data/`, or real `JWT_SECRET`, `AI_API_KEY`, `RESEND_API_KEY`, or OAuth credentials to git.

---

## 1. Local Persistent Development (H2 File)

Uses the `dev` profile by default (`./data/netzwerk.mv.db`). Flyway runs `V1__init_schema.sql` and `V2__v3_features.sql` automatically on first boot and seeds all 12 chapters and 1,956 words. Progress persists across restarts.

**Backend** (from repo root):
```powershell
mvn spring-boot:run
```
Optional integrations work cleanly when unset in dev:
- AI endpoints return `503 Service Unavailable` when `AI_API_KEY` is blank.
- Password reset OTPs are logged to the backend console when `RESEND_API_KEY` is blank.
- Google Sign-In stays hidden on the frontend when `VITE_GOOGLE_CLIENT_ID` is blank.

- API: `http://localhost:8080/api`
- Health: `http://localhost:8080/actuator/health` (and `http://localhost:8080/api/health`)
- H2 console (dev only): `http://localhost:8080/h2-console` (JDBC URL: `jdbc:h2:file:./data/netzwerk`, user: `sa`, empty password)

**Frontend** (separate terminal):
```powershell
cd frontend
npm install
npm run dev
```
Vite proxies `/api` to `http://localhost:8080`, so the app is ready at `http://localhost:5173`.

---

## 2. Local Docker Compose (PostgreSQL 16 + Nginx)

Runs three containers: `db` (`postgres:16-alpine` with named volume `pgdata`), `backend` (Spring Boot `prod` profile with an Actuator `healthcheck`), and `frontend` (Nginx serving the built SPA and proxying `/api/` to `backend:8080`).

1. **Create `.env` from the template:**
   ```bash
   cp .env.example .env
   ```
   ```powershell
   Copy-Item .env.example .env
   ```

2. **Generate a 256-bit Base64 `JWT_SECRET`** and edit `.env` to replace `DB_PASSWORD` and `JWT_SECRET` (the `prod` profile fails fast if `JWT_SECRET` is missing/blank). Optionally fill in `AI_*`, `RESEND_*`, `GOOGLE_CLIENT_ID`, and `VITE_GOOGLE_CLIENT_ID` — all are optional and default-safe so Compose boots cleanly without them:
   ```bash
   openssl rand -base64 32
   ```
   ```powershell
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
   ```

3. **Build and start:**
   ```bash
   docker compose up --build
   ```
   - App: `http://localhost:5173` (or `http://localhost:$FRONTEND_PORT`)
   - Backend API: `http://localhost:8080/api`
   - Health check: `http://localhost:8080/actuator/health`

4. **Stop (keeping Postgres data):**
   ```bash
   docker compose down
   ```
   Only pass `-v` (`docker compose down -v`) if you intentionally want to wipe the `pgdata` volume.

---

## 3. Low/Free-Cost Cloud Deploy (2–3 Friends)

### A. Database — Neon or Supabase (Free Postgres)
1. Create a free PostgreSQL database in [Neon](https://neon.tech) or [Supabase](https://supabase.com).
2. Grab the host, port (`5432`), database name, username, and password.
3. Build your JDBC URL (include `sslmode=require` for managed Postgres):
   ```text
   jdbc:postgresql://<host>:5432/<database>?sslmode=require
   ```
   Flyway applies `V1__init_schema.sql` and `V2__v3_features.sql`, and `DataSeeder` seeds the 12 chapters and 1,956 PDF words automatically on first backend startup.

### B. Backend — Render or Railway (Root `Dockerfile`)
1. Connect the repository and deploy using the root **`Dockerfile`** (port `8080`).
2. Configure environment variables:

   | Variable | Required | Default / Example | Purpose |
   |---|---|---|---|
   | `SPRING_PROFILES_ACTIVE` | Yes | `prod` | Enables PostgreSQL and disables the H2 console |
   | `DB_URL` | Yes | `jdbc:postgresql://<host>:5432/<database>?sslmode=require` | JDBC PostgreSQL connection URL |
   | `DB_USERNAME` | Yes | `postgres` | Postgres username |
   | `DB_PASSWORD` | Yes | *(secret)* | Postgres password |
   | `JWT_SECRET` | Yes | *(256-bit Base64 secret)* | HS256 JWT signing key |
   | `CORS_ALLOWED_ORIGINS` | Yes | `https://your-app.web.app` | Exact allowed frontend origins (comma-separated, no trailing slash) |
   | `JWT_EXPIRATION_DAYS` | No | `7` | JWT lifetime in days |
   | `AI_BASE_URL` | No | `https://integrate.api.nvidia.com` (NVIDIA Build, without `/v1`) or `https://api.kilo.ai` | OpenAI-compatible chat gateway root URL |
   | `AI_API_KEY` | No | *(blank / `disabled`)* | API key for the AI provider; when unset, AI endpoints return `503` cleanly |
   | `AI_MODEL` | No | `qwen/qwen4-35b-a3b` (or `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`) | Model ID sent to the AI gateway |
   | `APP_AI_DAILY_LIMIT` | No | `30` | Maximum AI requests per user per day |
   | `SMTP_HOST` / `SMTP_PORT` | No | `smtp.gmail.com` / `587` | SMTP server for password reset OTPs (preferred over Resend when `SMTP_USERNAME` and `SMTP_PASSWORD` are set) |
   | `SMTP_USERNAME` / `SMTP_PASSWORD` | No | *(blank)* | Gmail address and 16-char Google App Password for sending OTPs to any email without a custom domain |
   | `RESEND_API_KEY` | No | *(blank)* | Resend HTTPS API key for password reset OTP emails (fallback if SMTP is unset; logged to console in `dev`) |
   | `RESEND_FROM_EMAIL` | No | `WortiqA1 <onboarding@resend.dev>` | Sender address for OTP emails (use a verified domain in production) |
   | `GOOGLE_CLIENT_ID` | No | `<id>.apps.googleusercontent.com` | Google OAuth2 client ID used to verify ID tokens server-side |

3. Note: free-tier Render services sleep after inactivity, so the first request after idle time may take ~30–50 seconds.

### C. Frontend — Firebase Hosting, Vercel, or Cloudflare Pages (`frontend/`)
1. Connect the repository with:
   - **Root Directory:** `frontend`
   - **Build Command:** `npm ci && npm run build`
   - **Output Directory:** `dist`
2. Set the build-time environment variables:

   | Variable | Required | Default / Example | Purpose |
   |---|---|---|---|
   | `VITE_API_BASE_URL` | Yes | `https://<your-backend-host>/api` | Backend API base URL (baked in at build time) |
   | `VITE_GOOGLE_CLIENT_ID` | No | `<id>.apps.googleusercontent.com` | Enables the Google Sign-In button; must match backend `GOOGLE_CLIENT_ID` (button hides when unset) |

3. Ensure SPA fallback routing is enabled so refreshing `/chapters`, `/words`, `/stats`, or `/practice?scope=DUE` serves `index.html` (Firebase Hosting and Cloudflare Pages handle this via rewrite/default fallback; on Vercel, add a rewrite from `/(.*)` to `/index.html` in `vercel.json` if needed).
4. Once you have the final frontend URL, confirm it matches `CORS_ALLOWED_ORIGINS` on the backend (exact scheme + host, no trailing slash) and add it to the Authorized JavaScript origins in Google Cloud Console if using Google Sign-In. Redeploy if changed.

---

## 4. Monitoring & Uptime

Two unauthenticated health endpoints are exposed:

- **`GET /actuator/health`** — Spring Boot Actuator health check returning `{"status":"UP"}` (`show-details=never`, so no internal metadata or credentials are leaked). Also used by the `backend` container `healthcheck` in `docker-compose.yml`.
- **`GET /api/health`** — existing lightweight API health check for backward compatibility.

### Free UptimeRobot Setup
1. Sign up for a free account at [UptimeRobot](https://uptimerobot.com).
2. Create a new **HTTP(s)** monitor:
   - **URL:** `https://<your-backend-host>/actuator/health`
   - **Monitoring Interval:** every **5–10 minutes**
   - **Expected Status:** `200` (optionally enable keyword check for `"UP"`)
3. Add your email under **Alert Contacts** to get notified if the backend goes down. Pinging every 5–10 minutes also helps reduce cold starts on free-tier hosts.
