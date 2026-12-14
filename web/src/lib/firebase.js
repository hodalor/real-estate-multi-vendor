import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  getAuth,
  signInWithPhoneNumber,
  signInWithPopup,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let app;
let auth;

export function firebaseEnabled() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

export function getFirebaseAuth() {
  if (!firebaseEnabled()) {
    throw new Error('Google / phone sign-in is not configured yet.');
  }
  if (!app) {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
  }
  return auth;
}

export function mapFirebaseError(err) {
  const code = err?.code || '';
  if (code === 'auth/invalid-phone-number') return 'Enter a valid Ghana phone number.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Wait a few minutes and try again.';
  if (code === 'auth/invalid-verification-code') return 'That code is incorrect.';
  if (code === 'auth/code-expired') return 'That code expired. Request a new one.';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was cancelled.';
  }
  if (code === 'auth/popup-blocked') return 'Allow popups to continue with Google.';
  if (code === 'auth/billing-not-enabled' || code === 'auth/operation-not-allowed') {
    return 'PHONE_FALLBACK';
  }
  return err?.message || 'Something went wrong. Try again.';
}

function clearRecaptcha() {
  try {
    window.__nhRecaptcha?.clear();
  } catch {
    /* ignore */
  }
  window.__nhRecaptcha = null;
}

export async function sendFirebasePhoneOtp(phoneE164) {
  const firebaseAuth = getFirebaseAuth();
  clearRecaptcha();
  const verifier = new RecaptchaVerifier(firebaseAuth, 'recaptcha-container', { size: 'invisible' });
  window.__nhRecaptcha = verifier;
  const confirmation = await signInWithPhoneNumber(firebaseAuth, phoneE164, verifier);
  window.__nhPhoneConfirm = confirmation;
  return confirmation;
}

export async function confirmFirebasePhoneOtp(code) {
  const confirmation = window.__nhPhoneConfirm;
  if (!confirmation) throw new Error('Request a new code first.');
  const cred = await confirmation.confirm(String(code).trim());
  return cred.user.getIdToken();
}

export async function signInWithGoogle() {
  const firebaseAuth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(firebaseAuth, provider);
  return {
    idToken: await cred.user.getIdToken(),
    name: cred.user.displayName || '',
    email: cred.user.email || '',
    photo: cred.user.photoURL || '',
  };
}

export function teardownFirebasePhone() {
  clearRecaptcha();
  window.__nhPhoneConfirm = null;
}
