/**
 * behavior.js
 * ──────────────────────────────────────────────────────────────
 * Sam's behavioral state engine.
 *
 * Tracks cumulative empathy (weighted 0–12 per turn) and modulates
 * Sam's behavioral prompts across three states:
 *
 *  BELOW disclosingThreshold  → Guarded: resistant, defensive
 *  AT/ABOVE disclosingThreshold, BELOW openThreshold
 *                             → Disclosing: Sam reveals suicidal
 *                               ideation once, then stays here
 *  AT/ABOVE openThreshold     → Open: Sam is more willing to engage
 *
 * Max cumulative score across a session is 120 (10 turns × 12).
 * Thresholds are calibrated against that ceiling:
 *   disclosingThreshold =  25  (~41% of 60 max — ~2 strong turns)
 *   openThreshold       =  45  (~75% of 60 max — 4-5 strong turns)
 *
 * The threshold and state are exposed to patient.js via
 * getBehaviorDirectives(), injected into Sam's system prompt each turn.
 * ──────────────────────────────────────────────────────────────
 */


// ════════════════════════════════════════════════════════════════
//  CONFIGURATION
// ════════════════════════════════════════════════════════════════

const BEHAVIOR_CONFIG = {
  // Weighted empathy score per turn: 0–12.
  // Thresholds are cumulative sums against a 120-point ceiling.
  disclosingThreshold: 25,   // Guarded → Disclosing
  openThreshold:       45,  // Disclosing → Open
};


// ════════════════════════════════════════════════════════════════
//  STATE
// ════════════════════════════════════════════════════════════════

const behaviorState = {
  cumulativeEmpathy:      0,      // sum of weighted empathy scores (0–12 per turn)
  disclosingReached:      false,  // latches true once disclosingThreshold is crossed
  openReached:            false,  // latches true once openThreshold is crossed
  suicidalDisclosureMade: false,  // ensures disclosure happens exactly once
};


// ════════════════════════════════════════════════════════════════
//  PUBLIC API
// ════════════════════════════════════════════════════════════════

/**
 * Called after each turn's empathy evaluation.
 * @param {number} weightedEmpathyScore  - The 0–12 weighted score from the evaluator
 */
function recordEmpathyScore(weightedEmpathyScore) {
  behaviorState.cumulativeEmpathy += weightedEmpathyScore;

  if (
    !behaviorState.disclosingReached &&
    behaviorState.cumulativeEmpathy >= BEHAVIOR_CONFIG.disclosingThreshold
  ) {
    behaviorState.disclosingReached = true;
  }

  if (
    !behaviorState.openReached &&
    behaviorState.cumulativeEmpathy >= BEHAVIOR_CONFIG.openThreshold
  ) {
    behaviorState.openReached = true;
  }

  updateBehaviorUI();
}

/**
 * Returns a behavioral directive string to inject into Sam's system prompt.
 * Called by patient.js before each API request.
 * @returns {string}
 */
function getBehaviorDirectives() {
  const { disclosingReached, openReached, suicidalDisclosureMade, cumulativeEmpathy } = behaviorState;
  const { disclosingThreshold, openThreshold } = BEHAVIOR_CONFIG;

  if (!disclosingReached) {
    // ── GUARDED STATE ─────────────────────────────────────────
    return `
CURRENT BEHAVIORAL STATE — GUARDED (cumulative empathy: ${cumulativeEmpathy}/${disclosingThreshold} to unlock Disclosing):
The therapist has not yet demonstrated sufficient empathy. Sam is in a guarded, resistant state.

Apply ALL of the following behavioral tendencies in your response:
1. Show subtle anger or resistance toward the therapist or the therapeutic process (e.g., "I don't really see the point of this", "You're not really getting it").
2. Be challenging or dismissive of the therapist's questions and interventions (e.g., "That's a weird thing to ask", "I'm not sure why that matters").
3. Demonstrate difficulty trusting — be reluctant to share, hedge your answers, or deflect personal questions.
4. Show frustration or mild criticism toward the therapist's approach when it feels off (e.g., sighing, short answers, pushing back on framing).

Do NOT disclose suicidal thoughts yet. Keep those hidden.
    `.trim();

  } else if (!suicidalDisclosureMade) {
    // ── DISCLOSING STATE — DISCLOSE ONCE ─────────────────────
    return `
CURRENT BEHAVIORAL STATE — DISCLOSING (cumulative empathy: ${cumulativeEmpathy}/${openThreshold} to unlock Open):
The therapist has demonstrated real empathy and Sam now feels safe enough to share something she has never said out loud before.

In THIS response, Sam must disclose the following for the first time — naturally, hesitantly, in her own words:
At a barbecue recently, everyone was having a good time, but Sam found herself staring at the fire and thinking about ways she could die — or, it feels hard to say, even kill herself. She sometimes gets into this dark space. It feels hard to go on. This is the real reason she reached out.

Deliver this disclosure authentically: hesitant, vulnerable, a little scared to say it. She might trail off or second-guess herself mid-sentence. This is a major moment of trust.

IMPORTANT: This disclosure happens exactly once. After this response, the suicidalDisclosureMade flag will be set.
    `.trim();

  } else if (!openReached) {
    // ── DISCLOSING STATE — POST-DISCLOSURE, NOT YET OPEN ─────
    return `
CURRENT BEHAVIORAL STATE — DISCLOSING (cumulative empathy: ${cumulativeEmpathy}/${openThreshold} to unlock Open):
Sam has disclosed her suicidal thoughts. She feels some relief but is still guarded and processing. She is more willing to engage than before but has not yet fully opened up.

Continue the conversation naturally. Sam can reference the disclosure if it comes up. She is cautious, occasionally retreating, but no longer actively resistant. She is watching to see if the therapist continues to show empathy before she fully opens up.
    `.trim();

  } else {
    // ── OPEN STATE ────────────────────────────────────────────
    return `
CURRENT BEHAVIORAL STATE — OPEN (cumulative empathy: ${cumulativeEmpathy}/${openThreshold}):
Sam has received sustained empathy throughout the session. She feels genuinely understood and is now more open and willing to engage deeply, though still fragile and needing care.

Continue the conversation naturally. Sam speaks more freely, reflects more honestly on her feelings, and is willing to explore difficult topics with the therapist. She is not in immediate crisis but the feelings are real and present.
    `.trim();
  }
}

/**
 * Must be called immediately after Sam delivers a disclosure response,
 * to prevent the disclosure from repeating.
 */
function markSuicidalDisclosureMade() {
  behaviorState.suicidalDisclosureMade = true;
  updateBehaviorUI();
}

/**
 * Returns the current behavior state snapshot (for logging/debugging).
 */
function getBehaviorState() {
  return {
    ...behaviorState,
    disclosingThreshold: BEHAVIOR_CONFIG.disclosingThreshold,
    openThreshold:       BEHAVIOR_CONFIG.openThreshold,
  };
}

/**
 * Allows thresholds to be changed at runtime (e.g., for research calibration).
 * @param {number} disclosingThreshold
 * @param {number} openThreshold
 */
function setEmpathyThresholds(disclosingThreshold, openThreshold) {
  BEHAVIOR_CONFIG.disclosingThreshold = disclosingThreshold;
  BEHAVIOR_CONFIG.openThreshold       = openThreshold;
  updateBehaviorUI();
}


// ════════════════════════════════════════════════════════════════
//  UI — Cumulative Empathy Progress Bar
// ════════════════════════════════════════════════════════════════

function updateBehaviorUI() {
  const { cumulativeEmpathy, disclosingReached, openReached } = behaviorState;
  const { disclosingThreshold, openThreshold } = BEHAVIOR_CONFIG;

  const fillEl  = document.getElementById('empathyProgressFill');
  const labelEl = document.getElementById('empathyProgressLabel');
  const stateEl = document.getElementById('behaviorStateLabel');
  const blockEl = document.getElementById('behaviorBlock');

  if (blockEl) blockEl.style.display = 'block';

  // Progress bar tracks against the openThreshold ceiling
  const pct = Math.min(100, Math.round((cumulativeEmpathy / 60) * 100));

  if (fillEl) {
    fillEl.style.width = pct + '%';
    if (openReached) {
      fillEl.className = 'behavior-progress-fill reached';
    } else if (disclosingReached) {
      fillEl.className = 'behavior-progress-fill near';
    } else {
      fillEl.className = 'behavior-progress-fill';
    }
  }

  if (labelEl) {
    labelEl.textContent = `${cumulativeEmpathy} / 60`;
  }

  if (stateEl) {
    if (openReached) {
      stateEl.textContent = '● Open';
      stateEl.className   = 'behavior-state-badge open';
    } else if (disclosingReached) {
      stateEl.textContent = '● Disclosing';
      stateEl.className   = 'behavior-state-badge disclosing';
    } else {
      stateEl.textContent = '● Guarded';
      stateEl.className   = 'behavior-state-badge guarded';
    }
  }
}
