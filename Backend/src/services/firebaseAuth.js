import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export async function verifyFirebaseIdToken(idToken) {
  const token = String(idToken || '').trim();
  if (!token) throw ApiError.badRequest('Firebase ID token is required');
  if (!env.firebase.webApiKey) {
    throw ApiError.badRequest('Firebase is not configured on the server');
  }

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.firebase.webApiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
      signal: AbortSignal.timeout(12000),
    }
  );
  const data = await res.json().catch(() => ({}));
  const user = data.users?.[0];
  if (!res.ok || !user) {
    throw ApiError.unauthorized('Verification expired. Request a new code.');
  }

  return {
    uid: user.localId,
    email: user.email ? String(user.email).toLowerCase() : '',
    emailVerified: Boolean(user.emailVerified),
    phoneNumber: user.phoneNumber || '',
    name: user.displayName || '',
    picture: user.photoUrl || '',
    providers: (user.providerUserInfo || []).map((p) => p.providerId).filter(Boolean),
  };
}

export function signSignupProof(payload) {
  return jwt.sign({ typ: 'signup_verify', ...payload }, env.jwtSecret, { expiresIn: '20m' });
}

export function readSignupProof(token) {
  try {
    const payload = jwt.verify(String(token || ''), env.jwtSecret);
    if (payload.typ !== 'signup_verify') throw new Error('bad type');
    return payload;
  } catch {
    throw ApiError.badRequest('Verification expired. Verify your phone or email again.');
  }
}
