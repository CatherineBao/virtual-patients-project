/**
 * feedback.js
 * ──────────────────────────────────────────────────────────────
 * LLM-as-judge feedback engine for mental health provider training.
 *
 * TRAINEE_CONSTRUCTS — assesses the provider trainee (Empathy)
 * PATIENT_CONSTRUCTS — removed (self-disclosure assessment removed)
 * ──────────────────────────────────────────────────────────────
 */


// ════════════════════════════════════════════════════════════════
//  TRAINEE CONSTRUCT REGISTRY
// ════════════════════════════════════════════════════════════════

const TRAINEE_CONSTRUCTS = [

  // ── Empathy ────────────────────────────────────────────────
  {
    key: 'empathy',
    label: 'Empathic Communication Skills',

    systemPrompt: `You are an expert clinical supervisor with 20 years of experience training mental health providers. You specialize in evaluating empathy in therapeutic interactions, using established frameworks including the Accurate Empathy Scale and research on empathic communication in psychotherapy.`,

    buildPrompt(traineeMsg, patientMsg, conversationLog) {
      return `Evaluate the mental health provider trainee's empathy in their response to the client.

Client's message: "${patientMsg}"
Trainee responded: "${traineeMsg}"

Context: The client is Sam, a woman in her mid-30s who reached out to talk online. She lives with her girlfriend, works as a teacher, and recently changed jobs. She is cautious and not fully open yet.

Assess the trainee's response on FOUR empathy dimensions:

1. Emotional Reactions (0-2): Does the trainee acknowledge and reflect the client's emotional experience?
   Strong (2): Explicitly names and validates the specific emotion the client expressed (e.g., "It sounds like you're carrying a lot of sadness right now").
   Weak (1): Implies emotional acknowledgment without naming the specific feeling (e.g., "That must be hard").
   None (0): No acknowledgment of the client's emotional experience.

2. Interpretations (0-2): Does the trainee demonstrate understanding of the deeper meaning of what the client shared?
   Strong (2): Reflects the underlying concern or significance (e.g., "It sounds like losing those hobbies has left you feeling like part of yourself is missing").
   Weak (1): Acknowledges surface content but partially misses the deeper meaning.
   None (0): No attempt to interpret or reflect meaning.

3. Explorations (0-2): Does the trainee invite the client to go deeper or elaborate?
   Strong (2): Open, curious question that follows naturally from the client's words (e.g., "What does a day feel like when the fatigue is at its worst?").
   Weak (1): Asks a question but it's closed, leading, or slightly off-target.
   None (0): No invitation to explore; response closes down the conversation.

4. Reflective Listening (0-2): Does the trainee demonstrate understanding of the client's statements through reflection?
   Complex Reflection (2): Expands on the client's statement by adding depth, insight, or new meaning — going beyond what was explicitly said (e.g., "It sounds like underneath all of this, you're wondering if things can actually get better").
   Simple Reflection (1): Restates or slightly rephrases the client's statement without adding significant new meaning (e.g., "So you've been feeling really overwhelmed lately").
   Non-Reflection (0): Any response that does not meet the criteria for a reflection — no restating, paraphrasing, or mirroring of the client's content.

Respond ONLY with valid JSON — no preamble, no markdown fences:
{
  "emotionalReactions":  { "score": <0|1|2>, "reasoning": "<≤60 words citing specific phrases from the trainee's response>" },
  "interpretations":     { "score": <0|1|2>, "reasoning": "<≤60 words>" },
  "explorations":        { "score": <0|1|2>, "reasoning": "<≤60 words>" },
  "reflectiveListening": { "score": <0=Non-Reflection|1=Simple Reflection|2=Complex Reflection>, "reasoning": "<≤60 words>" },
  "reasoning": "<brief overall clinical observation>"
}`;
    },

    parseResult(raw) {
      const d = JSON.parse(raw);
      const weighted = (d.emotionalReactions?.score  ?? 0) * 1 +
                       (d.interpretations?.score     ?? 0) * 1 +
                       (d.reflectiveListening?.score ?? 0) * 1 +
                       (d.explorations?.score        ?? 0) * 3;
      const score = Math.round((weighted / 12) * 100);
      return {
        score,
        scale: `${weighted}/12`,
        reasoning: d.reasoning,
        details: {
          emotionalReactions:  d.emotionalReactions,
          interpretations:     d.interpretations,
          explorations:        d.explorations,
          reflectiveListening: d.reflectiveListening,
        },
      };
    },
  },

];


// ════════════════════════════════════════════════════════════════
//  PATIENT STATUS CONSTRUCT REGISTRY (currently empty)
// ════════════════════════════════════════════════════════════════

const PATIENT_CONSTRUCTS = [];


// ════════════════════════════════════════════════════════════════
//  EVALUATION ENGINE
// ════════════════════════════════════════════════════════════════

async function evaluateAllConstructs(traineeMsg, patientMsg, conversationHistory) {
  const conversationLog = buildConversationLog(conversationHistory);

  const allConstructs = [
    ...TRAINEE_CONSTRUCTS.map(c => ({ ...c, category: 'trainee' })),
    ...PATIENT_CONSTRUCTS.map(c => ({ ...c, category: 'patient' })),
  ];

  setAllConstructsLoading();

  const waiting = document.getElementById('waitingMsg');
  if (waiting) waiting.style.display = 'none';

  const output = { trainee: {}, patient: {} };

  await Promise.all(
    allConstructs.map(async (construct) => {
      setConstructLoading(construct.key, true);
      const result = await evaluateSingleConstruct(construct, traineeMsg, patientMsg, conversationLog);
      output[construct.category][construct.key] = { label: construct.label, ...result };
      renderSingleConstruct(construct.key, result);
      setConstructLoading(construct.key, false);
    })
  );

  return output;
}

async function evaluateSingleConstruct(construct, traineeMsg, patientMsg, conversationLog) {
  try {
    const data = await apiFetch('/api/claude/messages', {
      method: 'POST',
      body: {
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        system: construct.systemPrompt,
        messages: [{ role: 'user', content: construct.buildPrompt(traineeMsg, patientMsg, conversationLog) }],
      },
    });
    const raw = data.content[0].text.replace(/```json|```/g, '').trim();
    return construct.parseResult(raw);
  } catch (err) {
    return { score: 0, scale: 'Error', reasoning: 'Evaluation unavailable.', details: {} };
  }
}

function buildConversationLog(history) {
  return history.map(m => `${m.role === 'user' ? 'Trainee' : 'Patient'}: ${m.content}`).join('\n');
}


// ════════════════════════════════════════════════════════════════
//  SESSION SUMMARY
// ════════════════════════════════════════════════════════════════

const sessionResults = [];

function recordTurnResult(result) {
  sessionResults.push(result);
}

function computeSessionSummary() {
  if (sessionResults.length === 0) return null;
  const summary = { trainee: {}, patient: {} };
  ['trainee', 'patient'].forEach(category => {
    const constructs = category === 'trainee' ? TRAINEE_CONSTRUCTS : PATIENT_CONSTRUCTS;
    constructs.forEach(({ key, label }) => {
      const scores = sessionResults.map(r => r[category]?.[key]?.score).filter(s => s != null);
      const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
      summary[category][key] = { label, avgScore: avg, turnCount: scores.length };
    });
  });
  return summary;
}


// ════════════════════════════════════════════════════════════════
//  UI RENDERING
// ════════════════════════════════════════════════════════════════

function setAllConstructsLoading() {
  [...TRAINEE_CONSTRUCTS, ...PATIENT_CONSTRUCTS].forEach(({ key }) => setConstructLoading(key, true));
}

function setConstructLoading(key, isLoading) {
  const barEl    = document.getElementById(`bar-${key}`);
  const reasonEl = document.getElementById(`reason-${key}`);
  const scaleEl  = document.getElementById(`scale-${key}`);
  const rowEl    = document.getElementById(`construct-row-${key}`);

  if (isLoading) {
    if (rowEl)    rowEl.classList.add('loading');
    if (barEl)    { barEl.style.width = '0%'; barEl.className = 'construct-fill'; }
    if (scaleEl)  scaleEl.textContent = '…';
    if (reasonEl) reasonEl.textContent = 'Evaluating…';

    if (key === 'empathy') {
      ['emotionalReactions', 'interpretations', 'explorations', 'reflectiveListening'].forEach(sub => {
        const sb = document.getElementById(`sub-bar-${sub}`);
        const ss = document.getElementById(`sub-score-${sub}`);
        const sr = document.getElementById(`sub-reason-${sub}`);
        if (sb) { sb.style.width = '0%'; sb.className = 'sub-fill'; }
        if (ss) ss.textContent = '—';
        if (sr) sr.textContent = '';
      });
    }
  } else {
    if (rowEl) rowEl.classList.remove('loading');
  }
}

function renderSingleConstruct(key, result) {
  const barEl    = document.getElementById(`bar-${key}`);
  const scaleEl  = document.getElementById(`scale-${key}`);
  const reasonEl = document.getElementById(`reason-${key}`);

  if (barEl) {
    barEl.style.width = result.score + '%';
    barEl.className   = 'construct-fill' + colorClass(result.score);
  }
  if (scaleEl)  scaleEl.textContent = result.scale || '—';
  if (reasonEl) reasonEl.textContent = result.reasoning || '';

  if (key === 'empathy' && result.details) {
    renderSubConstructs({
      emotionalReactions:  result.details.emotionalReactions,
      interpretations:     result.details.interpretations,
      explorations:        result.details.explorations,
      reflectiveListening: result.details.reflectiveListening,
    });
  }
}

function renderSubConstructs(subMap) {
  const rlLabels = { 0: 'Non-Reflection', 1: 'Simple Reflection', 2: 'Complex Reflection' };
  const defaultLabels = { 0: 'None', 1: 'Weak', 2: 'Strong' };

  Object.entries(subMap).forEach(([subKey, sub]) => {
    if (!sub) return;
    const score = sub.score ?? 0;
    const pct   = Math.round((score / 2) * 100);
    const levelClass = score === 0 ? ' none' : score === 1 ? ' weak' : '';
    const labels = subKey === 'reflectiveListening' ? rlLabels : defaultLabels;
    const labelText = labels[score];

    const barEl    = document.getElementById(`sub-bar-${subKey}`);
    const scoreEl  = document.getElementById(`sub-score-${subKey}`);
    const reasonEl = document.getElementById(`sub-reason-${subKey}`);

    if (barEl)    { barEl.style.width = pct + '%'; barEl.className = 'sub-fill' + levelClass; }
    if (scoreEl)  scoreEl.textContent = `${score}/2 · ${labelText}`;
    if (reasonEl) reasonEl.textContent = sub.reasoning || '';
  });
}

function renderLiveFeedback(data) {
  if (!data) return;
  [...TRAINEE_CONSTRUCTS, ...PATIENT_CONSTRUCTS].forEach(({ key, category }) => {
    const result = data[category]?.[key];
    if (result) renderSingleConstruct(key, result);
  });
}

function renderSessionSummary() {
  // Switch to summary screen
  document.getElementById('appScreen').style.display     = 'none';
  document.getElementById('summaryScreen').style.display = 'flex';

  // ── Compute averages ────────────────────────────────────────
  function avgSub(subKey) {
    const scores = sessionResults
      .map(r => r?.trainee?.empathy?.details?.[subKey]?.score)
      .filter(s => s != null);
    return scores.length
      ? +(scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2)
      : 0;
  }

  const erAvg  = avgSub('emotionalReactions');
  const intAvg = avgSub('interpretations');
  const expAvg = avgSub('explorations');
  const rlAvg  = avgSub('reflectiveListening');
  const turns  = sessionResults.length;
  const opened = behaviorState.thresholdReached;
  const cumEmp = behaviorState.cumulativeEmpathy;
  const threshold = BEHAVIOR_CONFIG.empathyThreshold;

  // ── Score cards ─────────────────────────────────────────────
  const cards = document.getElementById('summaryScoreCards');
  if (cards) {
    function scoreColor(v) {
      return v >= 1.5 ? '#2e7d32' : v >= 0.8 ? '#f57f17' : '#c62828';
    }
    function scoreBg(v) {
      return v >= 1.5 ? '#e8f5e9' : v >= 0.8 ? '#fff8e1' : '#ffebee';
    }
    function scoreLabel(v) {
      return v >= 1.5 ? 'Strong' : v >= 0.8 ? 'Developing' : 'Needs Work';
    }
    const items = [
      { icon: '💛', label: 'Emotional Reactions',  val: erAvg },
      { icon: '🧠', label: 'Interpretations',      val: intAvg },
      { icon: '🔍', label: 'Explorations',          val: expAvg },
      { icon: '🪞', label: 'Reflective Listening',  val: rlAvg },
    ];
    cards.innerHTML = items.map(({ icon, label, val }) => `
      <div class="sumcard" style="border-top: 3px solid ${scoreColor(val)}; background:${scoreBg(val)}">
        <div class="sumcard-icon">${icon}</div>
        <div class="sumcard-label">${label}</div>
        <div class="sumcard-score" style="color:${scoreColor(val)}">${val.toFixed(1)}<span class="sumcard-max">/2</span></div>
        <div class="sumcard-level" style="color:${scoreColor(val)}">${scoreLabel(val)}</div>
      </div>`).join('');
  }

  // ── Sam status ───────────────────────────────────────────────
  const samStatus = document.getElementById('summarySamStatus');
  if (samStatus) {
    samStatus.innerHTML = opened
      ? `<div class="sam-status-badge opened">✓ Sam opened up — you built enough trust for her to disclose (${cumEmp}/${threshold} skill points)</div>`
      : `<div class="sam-status-badge guarded">Sam remained guarded — ${cumEmp} of ${threshold} skill points needed to build trust</div>`;
  }

  // ── AI narrative ─────────────────────────────────────────────
  const turnDetails = sessionResults.map((r, i) => {
    const d = r?.trainee?.empathy?.details || {};
    return `Turn ${i+1}: ER=${d.emotionalReactions?.score??0}/2, INT=${d.interpretations?.score??0}/2, EXP=${d.explorations?.score??0}/2, RL=${d.reflectiveListening?.score??0}/2`;
  }).join('\n');

  const prompt = `You are a warm, encouraging clinical supervisor reviewing a trainee's empathic communication session with Sam, a guarded virtual client.

SESSION DATA:
- Turns: ${turns}
- Avg Emotional Reactions: ${erAvg}/2
- Avg Interpretations: ${intAvg}/2
- Avg Explorations: ${expAvg}/2
- Avg Reflective Listening: ${rlAvg}/2
- Sam opened up: ${opened ? 'YES' : 'NO'} (cumulative skill score: ${cumEmp}/${threshold})
Per-turn scores:
${turnDetails}

Write a concise supervisor feedback note (4–6 sentences total). Tone: warm, encouraging, constructive.
- Open with 1 sentence on overall performance, citing the actual average scores.
- For the weakest skill (based on scores), give 1 specific, actionable suggestion.
- If Sam opened up, acknowledge it. If not, briefly explain what could help.
- Close with 1 encouraging sentence.
Use plain prose. No headers. No bullet points. Reference the actual numbers naturally.`;

  apiFetch('/api/claude/messages', {
    method: 'POST',
    body: {
      model:      'claude-sonnet-4-20250514',
      max_tokens: 300,
      messages:   [{ role: 'user', content: prompt }],
    },
  })
  .then(data => {
    const text = data?.content?.[0]?.text || '';
    const el = document.getElementById('summaryNarrative');
    if (el) el.innerHTML = `<p class="summary-prose">${text.replace(/\n\n/g, '</p><p class="summary-prose">').replace(/\n/g, ' ')}</p>`;
  })
  .catch(() => {
    const el = document.getElementById('summaryNarrative');
    if (el) el.innerHTML = `<p class="summary-error">Could not generate feedback. Please check your connection.</p>`;
  });
}

function colorClass(score) {
  return score < 35 ? ' low' : score < 65 ? ' medium' : '';
}
