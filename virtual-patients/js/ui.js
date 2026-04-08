/**
 * ui.js
 * ──────────────────────────────────────────────────────────────
 * Pure UI helper functions: chat rendering, tabs, timer,
 * textarea auto-resize, checklist, and session controls.
 * No AI logic lives here.
 * ──────────────────────────────────────────────────────────────
 */

// ── Session Timer ─────────────────────────────────────────────

let sessionSeconds = 0;

function startTimer() {
  const timerEl = document.getElementById('timer');
  setInterval(() => {
    sessionSeconds++;
    const m = String(Math.floor(sessionSeconds / 60)).padStart(2, '0');
    const s = String(sessionSeconds % 60).padStart(2, '0');
    timerEl.textContent = `${m}:${s}`;
  }, 1000);
}

// ── Chat Rendering ────────────────────────────────────────────

/**
 * Appends a message bubble to the chat.
 * @param {'patient'|'trainee'} role
 * @param {string} text
 */
function appendMessage(role, text) {
  const container = document.getElementById('chatMessages');
  const typing    = document.getElementById('typingIndicator');

  const isPatient = role === 'patient';
  const group     = document.createElement('div');
  group.className = `msg-group ${role}`;

  group.innerHTML = `
    <div class="msg-avatar ${isPatient ? 'patient-av' : 'trainee-av'}">
      ${isPatient ? 'S' : 'T'}
    </div>
    <div>
      <div class="msg-bubble">${escapeHtml(text)}</div>
      <div class="msg-time">${getCurrentTime()}</div>
    </div>`;

  container.insertBefore(group, typing);
  scrollToBottom();
}

function showTypingIndicator() {
  document.getElementById('typingIndicator').classList.add('visible');
  scrollToBottom();
}

function hideTypingIndicator() {
  document.getElementById('typingIndicator').classList.remove('visible');
}

function scrollToBottom() {
  const container = document.getElementById('chatMessages');
  if (!container) return;
  setTimeout(() => {
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
  }, 50);
}

function getCurrentTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

// ── Input Handling ────────────────────────────────────────────

function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 100) + 'px';
}

function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage(); // defined in app.js
  }
}

function clearInput() {
  const input = document.getElementById('chatInput');
  input.value = '';
  input.style.height = 'auto';
}

function getInputValue() {
  return document.getElementById('chatInput').value.trim();
}

// ── Tabs ──────────────────────────────────────────────────────

function switchTab(name, el) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  if (el) el.classList.add('active');
  const tabEl = document.getElementById(`tab-${name}`);
  if (tabEl) tabEl.classList.add('active');
  if (name === 'summary') {
    const waiting = document.getElementById('summaryWaiting');
    const panel   = document.getElementById('summaryPanel');
    if (panel && panel.style.display !== 'none' && waiting) waiting.style.display = 'none';
  }
}

// ── Checklist ─────────────────────────────────────────────────

function toggleCheck(input, id) {
  document.getElementById(id).classList.toggle('done', input.checked);
}



// ── Hints ─────────────────────────────────────────────────────

const HINT_MAX_USES = 2;
let hintsUsed       = 0;
let lastTraineeMsg  = '';
let hintGenerated   = false;
let hintExpanded    = false;

function showHintBlock() {
  const block = document.getElementById('hintBlock');
  if (block) block.style.display = 'block';
  // Collapse and reset on each new turn
  hintGenerated = false;
  hintExpanded  = false;
  const chevron = document.getElementById('hintChevron');
  const content = document.getElementById('hintContent');
  if (chevron) chevron.textContent = '▸';
  if (content) { content.style.display = 'none'; content.innerHTML = ''; }
  updateHintRemaining();
}

function updateHintRemaining() {
  const remainingEl = document.getElementById('hintRemaining');
  const header      = document.getElementById('hintHeader');
  if (!remainingEl) return;
  const left = HINT_MAX_USES - hintsUsed;
  if (left > 0) {
    remainingEl.textContent  = `${left} left`;
    remainingEl.className    = 'hint-remaining';
    if (header) header.style.cursor = 'pointer';
    if (header) header.onclick = toggleHintContent;
  } else {
    remainingEl.textContent  = 'No hints left';
    remainingEl.className    = 'hint-remaining hint-remaining-empty';
    if (header) header.style.cursor = 'default';
    if (header) header.onclick = null;
  }
}

function toggleHintContent() {
  if (hintsUsed >= HINT_MAX_USES) return;

  hintExpanded = !hintExpanded;
  const chevron = document.getElementById('hintChevron');
  const content = document.getElementById('hintContent');
  if (chevron) chevron.textContent = hintExpanded ? '▾' : '▸';
  if (content) content.style.display = hintExpanded ? 'block' : 'none';

  // Generate and count only on first open per turn
  if (hintExpanded && !hintGenerated) {
    hintGenerated = true;
    hintsUsed++;
    updateHintRemaining();
    generateHint();
  }
}

async function generateHint() {
  const contentEl = document.getElementById('hintContent');
  if (!contentEl) return;

  contentEl.innerHTML = '<div class="hint-loading"><span class="hint-spinner"></span> Generating…</div>';

  const history    = typeof conversationHistory !== 'undefined' ? conversationHistory : [];
  const lastPatient = [...history].reverse().find(m => m.role === 'assistant');
  const patientMsg  = lastPatient ? lastPatient.content : '';
  const recentLog   = history.slice(-6).map(m =>
    `${m.role === 'user' ? 'Trainee' : 'Patient'}: ${m.content}`
  ).join('\n');

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 150,
        system: `You are an expert clinical supervisor coaching a mental health provider trainee.
The trainee just responded to their patient. Write one improved alternative response they could have used instead.

The response must demonstrate all three empathy dimensions:
1. Emotional Reactions — explicitly name and validate the specific emotion the client expressed.
2. Interpretations — reflect the deeper meaning behind what the client shared.
3. Explorations — end with a warm, open-ended question inviting the client to go deeper.

Rules:
- Write in the trainee's voice, speaking directly to the client.
- Warm, natural, non-clinical tone.
- STRICT 25-word maximum. Count carefully before responding.
- Return ONLY the response text. No labels, no explanations, no quotes.`,
        messages: [{
          role: 'user',
          content: `Recent conversation:\n${recentLog}\n\nClient's message: "${patientMsg}"\nTrainee's actual response: "${lastTraineeMsg}"\n\nWrite a better empathic alternative (max 25 words).`,
        }],
      }),
    });

    const data = await res.json();
    const suggestion = data.content[0].text.trim();

    contentEl.innerHTML = `<p class="hint-text">"${escapeHtml(suggestion)}"</p>`;
  } catch (err) {
    contentEl.innerHTML = '<p class="hint-error">Could not generate suggestion. Please try again.</p>';
    // 
  }
}
