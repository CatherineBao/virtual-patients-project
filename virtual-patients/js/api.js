/**
 * api.js
 * ──────────────────────────────────────────────────────────────
 * Drop-in replacement for Firebase auth + Firestore.
 * Points at the MindBridge REST backend.
 *
 * SETUP:
 *   1. Set API_BASE to your Render backend URL
 *   2. In index.html swap:
 *        auth.mock.js  → auth.api.js   (included below as handleLogIn/handleSignUp/handleLogOut)
 *        logger.mock.js → this file
 *      Remove the Firebase <script> tags entirely.
 * ──────────────────────────────────────────────────────────────
 */

const API_BASE = (typeof BACKEND_URL !== 'undefined' ? BACKEND_URL : '').replace(/\/$/, '');

// ── Token helpers ─────────────────────────────────────────────

function getToken()        { return localStorage.getItem('mb_token'); }
function setToken(t)       { localStorage.setItem('mb_token', t); }
function clearToken()      { localStorage.removeItem('mb_token'); }
function getUser()         { return JSON.parse(localStorage.getItem('mb_user') || 'null'); }
function setUser(u)        { localStorage.setItem('mb_user', JSON.stringify(u)); }
function clearUser()       { localStorage.removeItem('mb_user'); }

async function apiFetch(path, options = {}) {
  const token = getToken();
  const res = await fetch(API_BASE + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

// ── Auth ──────────────────────────────────────────────────────

function initAuth() {
  const user = getUser();
  if (user && getToken()) {
    showApp(user);
  } else {
    showAuthScreen();
  }
}

async function handleLogIn() {
  const email    = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  if (!email || !password) { showAuthError('Please enter your email and password.'); return; }
  setAuthLoading(true);
  try {
    const { token, user } = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setToken(token);
    setUser(user);
    showApp(user);
  } catch (err) {
    showAuthError(err.message);
    setAuthLoading(false);
  }
}

async function handleSignUp() {
  const name     = document.getElementById('authName').value.trim();
  const email    = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  if (!name)               { showAuthError('Please enter your name.'); return; }
  if (!email)              { showAuthError('Please enter your email.'); return; }
  if (password.length < 6) { showAuthError('Password must be at least 6 characters.'); return; }
  setAuthLoading(true);
  try {
    const { token, user } = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: { email, password, displayName: name },
    });
    setToken(token);
    setUser(user);
    showApp(user);
  } catch (err) {
    showAuthError(err.message);
    setAuthLoading(false);
  }
}

async function handleLogOut() {
  if (!confirm('End your session and log out?')) return;
  await saveSessionToFirestore(true);
  clearToken();
  clearUser();
  showAuthScreen();
}

function showAuthScreen() {
  document.getElementById('authScreen').style.display = 'flex';
  document.getElementById('appScreen').style.display  = 'none';
}

function showApp(user) {
  document.getElementById('authScreen').style.display  = 'none';
  document.getElementById('appScreen').style.display   = 'none';
  document.getElementById('introScreen').style.display = 'flex';
  const nameEl = document.getElementById('topbarUserName');
  if (nameEl) nameEl.textContent = user.displayName || user.email;
  initSessionLog(user);
}

function startSession() {
  document.getElementById('introScreen').style.display = 'none';
  const appScreen = document.getElementById('appScreen');
  appScreen.style.display = 'flex';
  startTimer();
}

function showAuthError(msg) {
  const el = document.getElementById('authError');
  if (el) { el.textContent = msg; el.style.display = 'block'; }
}

function setAuthLoading(loading) {
  const btn     = document.getElementById('authSubmitBtn');
  const spinner = document.getElementById('authSpinner');
  if (btn)     btn.disabled = loading;
  if (spinner) spinner.style.display = loading ? 'inline-block' : 'none';
}

function toggleAuthMode() {
  const nameRow   = document.getElementById('authNameRow');
  const title     = document.getElementById('authTitle');
  const submitBtn = document.getElementById('authSubmitBtn');
  const toggleMsg = document.getElementById('authToggleMsg');
  const errorEl   = document.getElementById('authError');
  const isLogin   = nameRow.style.display === 'none';
  nameRow.style.display = isLogin ? 'block' : 'none';
  title.textContent     = isLogin ? 'Create Account' : 'Sign In';
  submitBtn.textContent = isLogin ? 'Create Account' : 'Sign In';
  submitBtn.onclick     = isLogin ? handleSignUp : handleLogIn;
  toggleMsg.innerHTML   = isLogin
    ? 'Already have an account? <a href="#" onclick="toggleAuthMode()">Sign in</a>'
    : 'New here? <a href="#" onclick="toggleAuthMode()">Create an account</a>';
  if (errorEl) errorEl.style.display = 'none';
}

// ── Session logger ────────────────────────────────────────────

let _sessionId   = null;
let _sessionData = null;

async function initSessionLog(user) {
  try {
    const session = await apiFetch('/api/sessions', {
      method: 'POST',
      body: {
        patientName:      'Sam',
        patientDiagnosis: 'Stress & Relationship Strain',
        openingMessage:   "Hi. I've never really done anything like this before... talking online, I mean. I just felt like I needed to talk to someone. I'm not totally sure where to start.",
      },
    });
    _sessionId   = session.id;
    _sessionData = { notes: '', durationSecs: 0 };
  } catch (err) {
    console.error('Failed to create session:', err.message);
  }
}

async function logTurn(traineeMsg, patientMsg, scores) {
  if (!_sessionId) return;
  try {
    await apiFetch(`/api/sessions/${_sessionId}/turns`, {
      method: 'POST',
      body: {
        traineeMsg,
        patientMsg,
        scores,
        behaviorState:     getBehaviorState()?.disclosingReached120
          ? (getBehaviorState()?.openReached120 ? 'open' : 'disclosing')
          : 'guarded',
        cumulativeEmpathy: typeof cumulativeEmpathy !== 'undefined' ? cumulativeEmpathy : null,
      },
    });
  } catch (err) {
    console.error('Failed to log turn:', err.message);
  }
}

async function saveSessionToFirestore(isFinal = false) {
  if (!_sessionId) return;
  const notesEl = document.getElementById('notesField');
  const notes   = notesEl ? notesEl.value : '';
  try {
    await apiFetch(`/api/sessions/${_sessionId}`, {
      method: 'PATCH',
      body: {
        notes,
        durationSecs: typeof sessionSeconds !== 'undefined' ? sessionSeconds : 0,
        isFinal,
      },
    });
    if (isFinal) showSaveIndicator('Session saved ✓');
  } catch (err) {
    console.error('Failed to save session:', err.message);
    if (isFinal) showSaveIndicator('Save failed — check connection', true);
  }
}

function showSaveIndicator(msg, isError = false) {
  const el = document.getElementById('saveIndicator');
  if (!el) return;
  el.textContent  = msg;
  el.style.color  = isError ? '#c0392b' : 'var(--sage-dark)';
  el.style.opacity = '1';
  setTimeout(() => { el.style.opacity = '0'; }, 3000);
}

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }
