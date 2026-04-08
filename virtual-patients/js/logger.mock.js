/**
 * logger.mock.js
 * ──────────────────────────────────────────────────────────────
 * PREVIEW MODE — No Firebase required.
 * Logs session data to the browser console only.
 * Swap this file for logger.js when Firebase is connected.
 * ──────────────────────────────────────────────────────────────
 */

let currentSessionData = null;

function initSessionLog(user) {
  currentSessionData = {
    userId:    user.uid,
    userName:  user.displayName || user.email,
    startedAt: new Date().toISOString(),
    transcript: [],
    turns: [],
    notes: '',
  };
  // 
}

function logTurn(traineeMsg, patientMsg, scores) {
  if (!currentSessionData) return;
  currentSessionData.transcript.push(
    { role: 'trainee', content: traineeMsg },
    { role: 'patient',  content: patientMsg }
  );
  currentSessionData.turns.push({
    turnIndex: currentSessionData.turns.length + 1,
    traineeMsg,
    patientMsg,
    scores,
    timestamp: new Date().toISOString(),
  });
  // 
}

function saveSessionToFirestore(isFinal = false) {
  if (!currentSessionData) return;
  const notesEl = document.getElementById('notesField');
  if (notesEl) currentSessionData.notes = notesEl.value;
  currentSessionData.durationSecs = sessionSeconds;
  if (isFinal) {
    currentSessionData.endedAt = new Date().toISOString();
    // 
    showSaveIndicator('Session saved ✓ (preview — console only)');
  }
}

function showSaveIndicator(msg, isError = false) {
  const el = document.getElementById('saveIndicator');
  if (!el) return;
  el.textContent = msg;
  el.style.color  = isError ? '#c0392b' : 'var(--sage-dark)';
  el.style.opacity = '1';
  setTimeout(() => { el.style.opacity = '0'; }, 3000);
}
