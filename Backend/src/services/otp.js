import crypto from 'node:crypto';
import VerificationChallenge from '../models/VerificationChallenge.js';
import { notify } from './notify.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { isGhanaMobile, normalizeEmail, toE164Ghana } from '../utils/phone.js';
import { signSignupProof } from './firebaseAuth.js';

const OTP_TTL_MS = 10 * 60 * 1000;

function hashCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

function sixDigit() {
  return String(crypto.randomInt(100000, 1000000));
}

export async function issueOtp({ channel, email, phone }) {
  let target;
  if (channel === 'email') {
    target = normalizeEmail(email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) throw ApiError.badRequest('Enter a valid email address');
  } else {
    target = toE164Ghana(phone);
    if (!isGhanaMobile(target)) throw ApiError.badRequest('Enter a valid Ghana phone number');
  }

  await VerificationChallenge.deleteMany({ channel, target, consumedAt: { $exists: false } });

  const code = sixDigit();
  await VerificationChallenge.create({
    channel,
    target,
    codeHash: hashCode(code),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });

  if (channel === 'email') {
    await notify.signupOtpEmail(target, code);
  } else {
    await notify.signupOtpSms(target, code);
  }

  const payload = {
    ok: true,
    channel,
    target: channel === 'email' ? target : target.replace(/(\d{5})\d+(\d{2})/, '$1••••$2'),
    expiresIn: 600,
  };
  if (env.nodeEnv !== 'production' && (!env.email.resendApiKey || (channel === 'phone' && !env.sms.hubtelClientId))) {
    payload.devCode = code;
  }
  return payload;
}

export async function consumeOtp({ channel, email, phone, code }) {
  const target = channel === 'email' ? normalizeEmail(email) : toE164Ghana(phone);
  if (!target) throw ApiError.badRequest('Email or phone is required');
  const raw = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(raw)) throw ApiError.badRequest('Enter the 6-digit code');

  const challenge = await VerificationChallenge.findOne({
    channel,
    target,
    consumedAt: { $exists: false },
  }).sort({ createdAt: -1 });

  if (!challenge || challenge.expiresAt < new Date()) {
    throw ApiError.badRequest('Code expired. Request a new one.');
  }
  if (challenge.attempts >= challenge.maxAttempts) {
    throw ApiError.badRequest('Too many attempts. Request a new code.');
  }

  challenge.attempts += 1;
  if (challenge.codeHash !== hashCode(raw)) {
    await challenge.save();
    throw ApiError.badRequest('That code is incorrect');
  }

  challenge.consumedAt = new Date();
  await challenge.save();

  const proof = channel === 'email'
    ? signSignupProof({ channel, email: target })
    : signSignupProof({ channel, phone: target });

  return { verificationToken: proof, channel, email: channel === 'email' ? target : undefined, phone: channel === 'phone' ? target : undefined };
}
