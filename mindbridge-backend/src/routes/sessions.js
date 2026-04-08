const express     = require('express');
const pool        = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// POST /api/sessions — start a new session
router.post('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `INSERT INTO sessions (user_id, patient_name, patient_diagnosis)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [
        req.user.userId,
        req.body.patientName     || 'Sam',
        req.body.patientDiagnosis || 'Stress & Relationship Strain',
      ]
    );
    // Seed with Sam's opening message
    if (req.body.openingMessage) {
      await pool.query(
        `INSERT INTO transcript_messages (session_id, role, content)
         VALUES ($1, 'patient', $2)`,
        [rows[0].id, req.body.openingMessage]
      );
    }
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create session' });
  }
});

// GET /api/sessions — list all sessions for current user
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, patient_name, started_at, ended_at, duration_secs, is_final
       FROM sessions WHERE user_id = $1 ORDER BY started_at DESC`,
      [req.user.userId]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch sessions' });
  }
});

// GET /api/sessions/:id — full session with transcript + turns
router.get('/:id', async (req, res) => {
  try {
    const { rows: sessions } = await pool.query(
      'SELECT * FROM sessions WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.userId]
    );
    if (!sessions[0]) return res.status(404).json({ error: 'Session not found' });

    const { rows: transcript } = await pool.query(
      'SELECT * FROM transcript_messages WHERE session_id = $1 ORDER BY created_at ASC',
      [req.params.id]
    );
    const { rows: turns } = await pool.query(
      'SELECT * FROM turns WHERE session_id = $1 ORDER BY turn_index ASC',
      [req.params.id]
    );

    res.json({ ...sessions[0], transcript, turns });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch session' });
  }
});

// PATCH /api/sessions/:id — auto-save (notes, duration)
router.patch('/:id', async (req, res) => {
  const { notes, durationSecs, isFinal } = req.body;
  try {
    const { rows } = await pool.query(
      `UPDATE sessions SET
         notes         = COALESCE($1, notes),
         duration_secs = COALESCE($2, duration_secs),
         is_final      = COALESCE($3, is_final),
         ended_at      = CASE WHEN $3 = TRUE THEN NOW() ELSE ended_at END
       WHERE id = $4 AND user_id = $5
       RETURNING *`,
      [notes, durationSecs, isFinal ?? null, req.params.id, req.user.userId]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Session not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update session' });
  }
});

// POST /api/sessions/:id/turns — log a completed exchange
router.post('/:id/turns', async (req, res) => {
  const {
    traineeMsg,
    patientMsg,
    scores,
    behaviorState,
    cumulativeEmpathy,
  } = req.body;

  if (!traineeMsg || !patientMsg) {
    return res.status(400).json({ error: 'traineeMsg and patientMsg are required' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Count existing turns to get turn_index
    const { rows: countRows } = await client.query(
      'SELECT COUNT(*) FROM turns WHERE session_id = $1',
      [req.params.id]
    );
    const turnIndex = parseInt(countRows[0].count, 10) + 1;

    // Insert transcript messages
    const now = new Date().toISOString();
    await client.query(
      `INSERT INTO transcript_messages (session_id, role, content, created_at)
       VALUES ($1, 'trainee', $2, $3), ($1, 'patient', $4, $3)`,
      [req.params.id, traineeMsg, now, patientMsg]
    );

    // Flatten scores
    const empathy  = scores?.trainee?.empathy ?? {};
    const details  = empathy.details ?? {};

    // Insert turn
    const { rows } = await client.query(
      `INSERT INTO turns (
         session_id, turn_index, trainee_msg, patient_msg,
         empathy_score, empathy_scale,
         emotional_reactions, interpretations,
         explorations, reflective_listening,
         behavior_state, cumulative_empathy
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING *`,
      [
        req.params.id, turnIndex, traineeMsg, patientMsg,
        empathy.score  ?? null,
        empathy.scale  ?? null,
        details.emotionalReactions?.score  ?? null,
        details.interpretations?.score     ?? null,
        details.explorations?.score        ?? null,
        details.reflectiveListening?.score ?? null,
        behaviorState    ?? null,
        cumulativeEmpathy ?? null,
      ]
    );

    await client.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Failed to log turn' });
  } finally {
    client.release();
  }
});

// DELETE /api/sessions/:id — remove a session
router.delete('/:id', async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM sessions WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.userId]
    );
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete session' });
  }
});

module.exports = router;
