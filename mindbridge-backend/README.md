# MindBridge Backend

REST API + PostgreSQL backend for the MindBridge training platform.
Replaces Firebase Auth + Firestore with a self-hosted stack deployable on Render.

## Stack

- **Node.js + Express** — REST API
- **PostgreSQL** — session, transcript, and turn storage
- **bcryptjs** — password hashing
- **jsonwebtoken** — stateless auth (7-day tokens)

---

## Deploy to Render (step by step)

### 1. Create a PostgreSQL database

1. Go to [render.com](https://render.com) → **New → PostgreSQL**
2. Name: `mindbridge-db`
3. Plan: Free (or Starter for persistence)
4. Click **Create Database**
5. Copy the **Internal Database URL** — you'll need it in step 3

### 2. Create a Web Service

1. **New → Web Service** → connect your GitHub repo
2. Settings:
   - **Name**: `mindbridge-api`
   - **Runtime**: Docker  *(Render auto-detects the Dockerfile)*
   - **Branch**: `main`
   - **Plan**: Free

### 3. Add environment variables

In your Web Service → **Environment** tab, add:

| Key | Value |
|-----|-------|
| `DATABASE_URL` | Internal Database URL from step 1 |
| `JWT_SECRET` | Run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` locally and paste the output |
| `NODE_ENV` | `production` |
| `FRONTEND_URL` | URL of your frontend (e.g. `https://mindbridge.onrender.com`) or `*` |

### 4. Run migrations

After first deploy, open the Render **Shell** tab for your web service and run:

```bash
npm run migrate
```

Or paste the contents of `migrations/001_schema.sql` directly into the **Render PostgreSQL → PSQL** console.

### 5. Wire up the frontend

In your frontend `index.html`:

1. **Remove** the Firebase `<script>` tags
2. **Replace** `auth.mock.js` and `logger.mock.js` with `api.js`
3. In `api.js`, set `API_BASE` to your Render web service URL:
   ```js
   const API_BASE = 'https://mindbridge-api.onrender.com';
   ```

That's it — no Firebase account needed.

---

## Local development

```bash
# 1. Install dependencies
npm install

# 2. Copy env file and fill in values
cp .env.example .env

# 3. Start Postgres + API with Docker Compose
docker compose up

# 4. Run migrations (first time only)
npm run migrate

# API is now at http://localhost:3001
```

Or without Docker — just run a local Postgres and set `DATABASE_URL` in `.env`:

```bash
npm run migrate
npm run dev
```

---

## API reference

### Auth

| Method | Path | Body | Description |
|--------|------|------|-------------|
| POST | `/api/auth/register` | `{ email, password, displayName }` | Create account |
| POST | `/api/auth/login` | `{ email, password }` | Sign in, returns JWT |

All `/api/sessions/*` routes require `Authorization: Bearer <token>`.

### Sessions

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/sessions` | Start a new session |
| GET | `/api/sessions` | List all sessions for user |
| GET | `/api/sessions/:id` | Full session with transcript + turns |
| PATCH | `/api/sessions/:id` | Auto-save notes / duration / finalise |
| POST | `/api/sessions/:id/turns` | Log a completed exchange + scores |
| DELETE | `/api/sessions/:id` | Delete a session |

### Health

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Returns `{ status: "ok" }` — used by Render |

---

## Database schema

```
users
  id, email, password_hash, display_name, created_at

sessions
  id, user_id, patient_name, patient_diagnosis,
  started_at, ended_at, duration_secs, notes, is_final

transcript_messages
  id, session_id, role (trainee|patient), content, created_at

turns
  id, session_id, turn_index,
  trainee_msg, patient_msg,
  empathy_score, empathy_scale,
  emotional_reactions, interpretations, explorations, reflective_listening,
  behavior_state, cumulative_empathy,
  created_at
```
