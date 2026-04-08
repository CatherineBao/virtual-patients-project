# Virtual Patients — Mental Health Provider Training Platform

A browser-based simulation tool for training mental health providers in empathic communication.
Trainees practice therapeutic conversations with AI-powered virtual patients and receive
real-time empathy feedback.

Developed as part of the **CMU NIMH MindBridge Project** (R01 MH139114).

---

## Project Structure

```
virtual-patients-project/
├── virtual-patients/          ← Frontend app
│   ├── index.html             ← Full app (persona select, auth, session, summary)
│   ├── css/
│   │   └── styles.css         ← All styles and design tokens
│   └── js/
│       ├── config.js          ← YOUR API KEY GOES HERE (gitignored)
│       ├── config.example.js  ← Safe template to copy from
│       ├── patient.js         ← Persona base prompts + Claude API calls
│       ├── behavior.js        ← Adaptive state engine (Guarded → Disclosing → Open)
│       ├── feedback.js        ← LLM-as-judge scoring (4 empathy dimensions)
│       ├── app.js             ← Main orchestrator
│       ├── ui.js              ← DOM helpers, timer, chat rendering
│       ├── auth.mock.js       ← Mock auth for local/demo use ← USE THIS LOCALLY
│       ├── auth.js            ← Real Firebase auth (production)
│       ├── logger.mock.js     ← Mock session logger (console only) ← USE THIS LOCALLY
│       ├── logger.js          ← Real Firestore logger (production)
│       ├── firebase-config.js ← Firebase credentials (production)
│       └── api.js             ← REST backend client (replaces Firebase)
│
├── mindbridge-backend/        ← Self-hosted backend (optional — replaces Firebase)
│   ├── src/
│   │   ├── index.js           ← Express server
│   │   ├── db.js              ← PostgreSQL connection pool
│   │   ├── migrate.js         ← Migration runner
│   │   ├── routes/
│   │   │   ├── auth.js        ← POST /api/auth/register + login
│   │   │   └── sessions.js    ← Session CRUD + turn logging
│   │   └── middleware/
│   │       └── auth.js        ← JWT verification
│   ├── migrations/
│   │   └── 001_schema.sql     ← users, sessions, transcript_messages, turns
│   ├── api.js                 ← Frontend drop-in client
│   ├── Dockerfile             ← For Render deployment
│   ├── docker-compose.yml     ← Local dev with Postgres
│   ├── .env.example
│   ├── package.json
│   └── README.md              ← Full Render deployment instructions
│
├── behavior-logic-diagram.html ← Visual diagram of the adaptive state machine
├── persona-comparison.docx    ← Sam vs Alex comparison table (all states)
└── README.md                  ← This file
```

---

## Four Virtual Patients

| Name | Type | Persona | Key challenge |
|------|------|---------|---------------|
| Sam 1 | Static | Mid-30s teacher, relationship strain | Terse, guarded — earn her words |
| Sam 2 | Adaptive | Mid-30s teacher, relationship strain | State shifts with empathy score |
| Alex 1 | Static | Late 20s banker, grief after brother's death | Verbose, hard to redirect |
| Alex 2 | Adaptive | Late 20s banker, grief after brother's death | State shifts; layered disclosures |

**Adaptive thresholds (score 0–120, max 12/turn over 10 turns):**
- Guarded: 0–47
- Disclosing: 48–89 (first disclosure fires once on entry)
- Open: 90–120

---

## Quickstart (local demo)

### 1. Add your Anthropic API key

```bash
cp virtual-patients/js/config.example.js virtual-patients/js/config.js
```

Open `js/config.js` and replace the placeholder:

```js
const ANTHROPIC_API_KEY = 'sk-ant-...your-key-here...';
```

### 2. Run a local server

```bash
cd virtual-patients
python3 -m http.server 8080
```

Open http://localhost:8080

### 3. Sign in

Use any email and password — mock auth accepts anything.

---

## Scoring

Each trainee response is evaluated by Claude (LLM-as-judge) across four dimensions:

| Dimension | Weight | Max per turn |
|-----------|--------|-------------|
| 💛 Emotional Reactions | ×1 | 2 |
| 🧠 Interpretations | ×1 | 2 |
| 🪞 Reflective Listening | ×1 | 2 |
| 🔍 Explorations | ×3 | 6 |
| **Total** | | **12** |

---

## Production Deployment

See `mindbridge-backend/README.md` for full Render deployment instructions.
See `virtual-patients/js/firebase-config.js` for Firebase setup.
