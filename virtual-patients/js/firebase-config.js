/**
 * firebase-config.js
 * ──────────────────────────────────────────────────────────────
 * SETUP INSTRUCTIONS
 * ─────────────────────────────────────────────────────────────
 * 1. Go to https://console.firebase.google.com
 * 2. Click "Add project" → give it a name → Create
 * 3. In the project dashboard, click the </> (Web) icon
 * 4. Register your app → copy the firebaseConfig object below
 * 5. In the Firebase console:
 *    - Go to Authentication → Get Started → Email/Password → Enable
 *    - Go to Firestore Database → Create database → Start in test mode
 * 6. Replace the placeholder values below with your config
 * ──────────────────────────────────────────────────────────────
 */

const firebaseConfig = {
  apiKey:            "YOUR_API_KEY",
  authDomain:        "YOUR_PROJECT_ID.firebaseapp.com",
  projectId:         "YOUR_PROJECT_ID",
  storageBucket:     "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId:             "YOUR_APP_ID",
};

// Initialise Firebase
firebase.initializeApp(firebaseConfig);
