/**
 * logger.js
 * ──────────────────────────────────────────────────────────────
 * Handles all Firestore logging for a training session.
 *
 * DATA STRUCTURE IN FIRESTORE
 * ─────────────────────────────
 * sessions/{sessionId}
 *   ├── userId        : string
 *   ├── userEmail     : string
 *   ├── userName      : string
 *   ├── patientName   : string
 *   ├── startedAt     : timestamp
 *   ├── endedAt       : timestamp | null
 *   ├── durationSecs  : number
 *   ├── notes         : string
 *   ├── transcript    : [ { role, content, timestamp } ]
 *   └── turns         : [ { turnIndex, traineeMsg, patientMsg, scores, timestamp } ]
 *
 * USAGE
 * ─────────────────────────────
 *   initSessionLog(user)           — call once when user logs in
 *   logTurn(traineeMsg, patientMsg, scores)  — call after each exchange
 *   saveSessionToFirestore(isFinal) — call to persist; isFinal=true on end
 * ──────────────────────────────────────────────────────────────
 */

// ── In-memory session buffer ──────────────────────────────────

let currentSessionId   = null;
let currentSessionData = null;

// ── Initialise ────────────────────────────────────────────────

/**
 * Creates a new session document in Firestore and buffers it locally.
 * Called once after successful login.
 */
function initSessionLog(user) {
  currentSessionId = firebase.firestore().collection('sessions').doc().id;

  currentSessionData = {
    userId:       user.uid,
    userEmail:    user.email,
    userName:     user.displayName || user.email,
    patientName:  CUSTOMER_PERSONA.name,
    patientDiagnosis: CUSTOMER_PERSONA.issueType,
    startedAt:    firebase.firestore.FieldValue.serverTimestamp(),
    endedAt:      null,
    durationSecs: 0,
    notes:        '',
    transcript:   [
      // Seed with Maya's opening message
      {
        role:      'patient',
        content:   conversationHistory[0].content,
        timestamp: new Date().toISOString(),
      }
    ],
    turns: [],
  };

  // Write the initial document immediately so it appears in admin view
  saveSessionToFirestore(false);
}

// ── Log a Turn ────────────────────────────────────────────────

/**
 * Appends a completed exchange (trainee + patient + scores) to the buffer.
 * Call this after evaluateAllConstructs() resolves.
 *
 * @param {string} traineeMsg  - Therapist's message
 * @param {string} patientMsg  - Patient's reply
 * @param {Object} scores      - Output of evaluateAllConstructs()
 */
function logTurn(traineeMsg, patientMsg, scores) {
  if (!currentSessionData) return;

  const now = new Date().toISOString();

  // Append to flat transcript
  currentSessionData.transcript.push(
    { role: 'trainee', content: traineeMsg, timestamp: now },
    { role: 'patient',  content: patientMsg,  timestamp: now }
  );

  // Append structured turn with scores
  const turnIndex = currentSessionData.turns.length + 1;
  currentSessionData.turns.push({
    turnIndex,
    traineeMsg,
    patientMsg,
    scores: flattenScores(scores),
    timestamp: now,
  });

  // Auto-save after every turn (non-blocking)
  saveSessionToFirestore(false);
}

// ── Save to Firestore ─────────────────────────────────────────

/**
 * Persists the current session buffer to Firestore.
 * @param {boolean} isFinal - If true, marks session as ended and saves notes
 */
async function saveSessionToFirestore(isFinal = false) {
  if (!currentSessionId || !currentSessionData) return;

  // Pull latest notes from the textarea
  const notesEl = document.getElementById('notesField');
  if (notesEl) currentSessionData.notes = notesEl.value;

  // Update duration
  currentSessionData.durationSecs = sessionSeconds;

  const payload = { ...currentSessionData };

  if (isFinal) {
    payload.endedAt = firebase.firestore.FieldValue.serverTimestamp();
    showSaveIndicator('Session saved ✓');
  }

  try {
    await firebase.firestore()
      .collection('sessions')
      .doc(currentSessionId)
      .set(payload, { merge: true });
  } catch (err) {
    console.error('Firestore save error:', err);
    showSaveIndicator('Save failed — check connection', true);
  }
}

// ── Helpers ───────────────────────────────────────────────────

/**
 * Flattens the nested scores object into a flat record for easy querying.
 * e.g. { trainee: { empathy: { score: 67, ... } }, patient: { selfDisclosure: ... } }
 * → { empathy_score: 67, empathy_scale: "4/6", selfDisclosure_score: 50, ... }
 */
function flattenScores(scores) {
  const flat = {};
  ['trainee', 'patient'].forEach(cat => {
    Object.entries(scores[cat] || {}).forEach(([key, val]) => {
      flat[`${key}_score`] = val.score ?? null;
      flat[`${key}_scale`] = val.scale ?? null;
      // For empathy, also store sub-scores
      if (key === 'empathy' && val.details) {
        ['emotionalReactions', 'interpretations', 'explorations'].forEach(sub => {
          flat[`empathy_${sub}`] = val.details[sub]?.score ?? null;
        });
      }
    });
  });
  return flat;
}

/**
 * Briefly shows a save status indicator in the topbar.
 */
function showSaveIndicator(msg, isError = false) {
  const el = document.getElementById('saveIndicator');
  if (!el) return;
  el.textContent  = msg;
  el.style.color  = isError ? '#c0392b' : 'var(--sage-dark)';
  el.style.opacity = '1';
  setTimeout(() => { el.style.opacity = '0'; }, 3000);
}
