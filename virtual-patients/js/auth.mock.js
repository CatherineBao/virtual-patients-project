/**
 * auth.mock.js
 * ──────────────────────────────────────────────────────────────
 * PREVIEW MODE — No Firebase required.
 * Accepts any email + password (min 1 character each).
 * Swap this file for auth.js when Firebase is connected.
 * ──────────────────────────────────────────────────────────────
 */

function initAuth() {
  showAuthScreen();
}

async function handleLogIn() {
  const email    = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  if (!email || !password) { showAuthError('Please enter your email and password.'); return; }
  setAuthLoading(true);
  await delay(600); // simulate network
  const user = { uid: 'preview-user', email, displayName: email.split('@')[0] };
  showApp(user);
}

async function handleSignUp() {
  const name     = document.getElementById('authName').value.trim();
  const email    = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  if (!name)     { showAuthError('Please enter your name.'); return; }
  if (!email)    { showAuthError('Please enter your email.'); return; }
  if (password.length < 6) { showAuthError('Password must be at least 6 characters.'); return; }
  setAuthLoading(true);
  await delay(600);
  const user = { uid: 'preview-user', email, displayName: name };
  showApp(user);
}

async function handleLogOut() {
  if (!confirm('End your session and log out?')) return;
  showAuthScreen();
}

function showAuthScreen() {
  document.getElementById('authScreen').style.display = 'flex';
  document.getElementById('appScreen').style.display  = 'none';
}

function startSession() {
  document.getElementById('introScreen').style.display = 'none';
  const appScreen = document.getElementById('appScreen');
  appScreen.style.display = 'flex';
  startTimer();
}

function showApp(user) {
  document.getElementById('authScreen').style.display  = 'none';
  document.getElementById('appScreen').style.display   = 'none';
  document.getElementById('introScreen').style.display = 'flex';
  const nameEl = document.getElementById('topbarUserName');
  if (nameEl) nameEl.textContent = user.displayName || user.email;
  initSessionLog(user);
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

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }
