/**
 * auth.js
 * ──────────────────────────────────────────────────────────────
 * Handles Firebase Authentication: sign up, log in, log out,
 * and auth state changes that gate access to the main app.
 *
 * SETUP:
 *   Replace the firebaseConfig object in firebase-config.js
 *   with your own project credentials from the Firebase Console.
 * ──────────────────────────────────────────────────────────────
 */

// ── Auth State Gate ───────────────────────────────────────────

/**
 * Called once on page load. Shows login screen or main app
 * depending on whether the user is already signed in.
 */
function initAuth() {
  firebase.auth().onAuthStateChanged(user => {
    if (user) {
      showApp(user);
    } else {
      showAuthScreen();
    }
  });
}

// ── Sign Up ───────────────────────────────────────────────────

async function handleSignUp() {
  const name     = document.getElementById('authName').value.trim();
  const email    = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  const errorEl  = document.getElementById('authError');

  if (!name) { showAuthError('Please enter your name.'); return; }

  setAuthLoading(true);
  try {
    const cred = await firebase.auth().createUserWithEmailAndPassword(email, password);
    await cred.user.updateProfile({ displayName: name });
    // onAuthStateChanged will fire and call showApp()
  } catch (err) {
    showAuthError(firebaseErrorMessage(err.code));
    setAuthLoading(false);
  }
}

// ── Log In ────────────────────────────────────────────────────

async function handleLogIn() {
  const email    = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;

  setAuthLoading(true);
  try {
    await firebase.auth().signInWithEmailAndPassword(email, password);
    // onAuthStateChanged will fire and call showApp()
  } catch (err) {
    showAuthError(firebaseErrorMessage(err.code));
    setAuthLoading(false);
  }
}

// ── Log Out ───────────────────────────────────────────────────

async function handleLogOut() {
  if (!confirm('End your session and log out?')) return;
  await saveSessionToFirestore(true); // final save before logout
  await firebase.auth().signOut();
  // onAuthStateChanged fires → showAuthScreen()
}

// ── UI Helpers ────────────────────────────────────────────────

function showAuthScreen() {
  document.getElementById('authScreen').style.display  = 'flex';
  document.getElementById('appScreen').style.display   = 'none';
}

function showApp(user) {
  document.getElementById('authScreen').style.display  = 'none';
  document.getElementById('appScreen').style.display   = 'flex';

  // Show user name in topbar
  const nameEl = document.getElementById('topbarUserName');
  if (nameEl) nameEl.textContent = user.displayName || user.email;

  // Initialise a new session log in Firestore
  initSessionLog(user);

  // Start the session timer
  startTimer();
}

function showAuthError(msg) {
  const el = document.getElementById('authError');
  if (el) { el.textContent = msg; el.style.display = 'block'; }
}

function setAuthLoading(loading) {
  const btn = document.getElementById('authSubmitBtn');
  if (btn) btn.disabled = loading;
  const spinner = document.getElementById('authSpinner');
  if (spinner) spinner.style.display = loading ? 'inline-block' : 'none';
}

// Toggle between Login and Sign Up forms
function toggleAuthMode() {
  const nameRow   = document.getElementById('authNameRow');
  const title     = document.getElementById('authTitle');
  const submitBtn = document.getElementById('authSubmitBtn');
  const toggleMsg = document.getElementById('authToggleMsg');
  const errorEl   = document.getElementById('authError');

  const isLogin = nameRow.style.display === 'none';
  nameRow.style.display   = isLogin ? 'block' : 'none';
  title.textContent       = isLogin ? 'Create Account' : 'Sign In';
  submitBtn.textContent   = isLogin ? 'Create Account' : 'Sign In';
  submitBtn.onclick       = isLogin ? handleSignUp : handleLogIn;
  toggleMsg.innerHTML     = isLogin
    ? 'Already have an account? <a href="#" onclick="toggleAuthMode()">Sign in</a>'
    : 'New here? <a href="#" onclick="toggleAuthMode()">Create an account</a>';
  if (errorEl) errorEl.style.display = 'none';
}

// ── Firebase Error Messages ────────────────────────────────────

function firebaseErrorMessage(code) {
  const map = {
    'auth/email-already-in-use':    'An account with this email already exists.',
    'auth/invalid-email':           'Please enter a valid email address.',
    'auth/weak-password':           'Password must be at least 6 characters.',
    'auth/user-not-found':          'No account found with this email.',
    'auth/wrong-password':          'Incorrect password. Please try again.',
    'auth/too-many-requests':       'Too many attempts. Please try again later.',
    'auth/invalid-credential':      'Invalid email or password.',
  };
  return map[code] || 'Something went wrong. Please try again.';
}
