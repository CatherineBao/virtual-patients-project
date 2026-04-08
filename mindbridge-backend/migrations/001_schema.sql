-- MindBridge PostgreSQL schema
-- Run with: node src/migrate.js
-- or paste directly into your Render PostgreSQL console

-- ── Users ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name  TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Sessions ────────────────────────────────────────────────────
-- One row per training session. Auto-saved throughout, finalised on end.
CREATE TABLE IF NOT EXISTS sessions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_name     TEXT NOT NULL DEFAULT 'Sam',
  patient_diagnosis TEXT NOT NULL DEFAULT 'Stress & Relationship Strain',
  started_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at         TIMESTAMPTZ,
  duration_secs    INTEGER NOT NULL DEFAULT 0,
  notes            TEXT NOT NULL DEFAULT '',
  is_final         BOOLEAN NOT NULL DEFAULT FALSE
);

-- ── Transcript ──────────────────────────────────────────────────
-- Every message in chronological order (trainee + patient).
CREATE TABLE IF NOT EXISTS transcript_messages (
  id          BIGSERIAL PRIMARY KEY,
  session_id  UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('trainee', 'patient')),
  content     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Turns ────────────────────────────────────────────────────────
-- One row per exchange. Stores the flat empathy scores for analytics.
CREATE TABLE IF NOT EXISTS turns (
  id                       BIGSERIAL PRIMARY KEY,
  session_id               UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  turn_index               INTEGER NOT NULL,

  trainee_msg              TEXT NOT NULL,
  patient_msg              TEXT NOT NULL,

  -- Weighted composite (0–12)
  empathy_score            INTEGER,
  empathy_scale            TEXT,

  -- Sub-dimension raw scores (0–2 each)
  emotional_reactions      INTEGER,
  interpretations          INTEGER,
  explorations             INTEGER,
  reflective_listening     INTEGER,

  -- Behavioral state at time of turn
  behavior_state           TEXT CHECK (behavior_state IN ('guarded', 'disclosing', 'open')),
  cumulative_empathy       INTEGER,

  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Indexes ──────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_sessions_user_id    ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_transcript_session  ON transcript_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_turns_session       ON turns(session_id);
