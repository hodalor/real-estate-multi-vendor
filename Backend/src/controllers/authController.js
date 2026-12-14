import crypto from 'node:crypto';
import User from '../models/User.js';
import { signToken } from '../middleware/auth.js';
import { ApiError } from '../utils/ApiError.js';
import { effectivePermissions, permissionCatalog } from '../constants/permissions.js';
import { notify } from '../services/notify.js';
import { env } from '../config/env.js';
import { isGhanaMobile, normalizeEmail, toE164Ghana } from '../utils/phone.js';
import { issueOtp, consumeOtp } from '../services/otp.js';
import { readSignupProof, verifyFirebaseIdToken } from '../services/firebaseAuth.js';

function uniqueProviders(list) {
  return [...new Set((list || []).filter(Boolean))];
}

async function assertContactFree({ email, phone, firebaseUid }) {
  if (email) {
    const exists = await User.findOne({ email: normalizeEmail(email) });
    if (exists) throw new ApiError(409, 'An account with this email already exists. Sign in instead.');
  }
  if (phone) {
    const exists = await User.findOne({ phone });
    if (exists) throw new ApiError(409, 'An account with this phone already exists. Sign in instead.');
  }
  if (firebaseUid) {
    const exists = await User.findOne({ firebaseUid });
    if (exists) throw new ApiError(409, 'This Google or phone login is already linked to an account.');
  }
}

export async function sendOtp(req, res) {
  const channel = req.body.channel === 'email' ? 'email' : 'phone';
  const email = normalizeEmail(req.body.email);
  const phone = toE164Ghana(req.body.phone);
  if (channel === 'email') {
    if (!email) throw ApiError.badRequest('Email is required');
    const exists = await User.findOne({ email });
    if (exists) throw new ApiError(409, 'An account with this email already exists. Sign in instead.');
  } else {
    if (!isGhanaMobile(phone)) throw ApiError.badRequest('Enter a valid Ghana phone number');
    const exists = await User.findOne({ phone });
    if (exists) throw new ApiError(409, 'An account with this phone already exists. Sign in instead.');
  }
  const result = await issueOtp({ channel, email, phone });
  res.json(result);
}

export async function verifyOtp(req, res) {
  const channel = req.body.channel === 'email' ? 'email' : 'phone';
  const result = await consumeOtp({
    channel,
    email: req.body.email,
    phone: req.body.phone,
    code: req.body.code,
  });
  res.json(result);
}

export async function firebaseAuth(req, res) {
  const fb = await verifyFirebaseIdToken(req.body.idToken);
  let user =
    (fb.uid && (await User.findOne({ firebaseUid: fb.uid }))) ||
    (fb.email && (await User.findOne({ email: fb.email }))) ||
    (fb.phoneNumber && (await User.findOne({ phone: fb.phoneNumber })));

  if (user) {
    if (!user.isActive) throw ApiError.forbidden('This account has been disabled');
    if (fb.uid && !user.firebaseUid) user.firebaseUid = fb.uid;
    if (fb.phoneNumber && !user.phone) user.phone = fb.phoneNumber;
    if (fb.phoneNumber) user.phoneVerified = true;
    if (fb.emailVerified) user.emailVerified = true;
    const extra = [];
    if (fb.providers.includes('google.com')) extra.push('google');
    if (fb.phoneNumber || fb.providers.includes('phone')) extra.push('phone');
    user.authProviders = uniqueProviders([...(user.authProviders || []), ...extra]);
    user.lastLoginAt = new Date();
    await user.save();
    return res.json({ user, token: signToken(user) });
  }

  res.json({
    needsProfile: true,
    profile: {
      email: fb.email || '',
      name: fb.name || '',
      phone: fb.phoneNumber || '',
      picture: fb.picture || '',
      emailVerified: fb.emailVerified,
      phoneVerified: Boolean(fb.phoneNumber),
    },
  });
}

export async function register(req, res) {
  const method = ['phone', 'email', 'google'].includes(req.body.method) ? req.body.method : '';
  const name = String(req.body.name || '').trim();
  if (!name) throw ApiError.badRequest('Name is required');
  if (!method) throw ApiError.badRequest('Verify your phone or email before creating an account');

  let resolvedEmail = normalizeEmail(req.body.email);
  let resolvedPhone = req.body.phone ? toE164Ghana(req.body.phone) : '';
  let emailVerified = false;
  let phoneVerified = false;
  let firebaseUid;
  const providers = ['password'];

  if (req.body.firebaseIdToken) {
    const fb = await verifyFirebaseIdToken(req.body.firebaseIdToken);
    firebaseUid = fb.uid;
    if (fb.phoneNumber) {
      phoneVerified = true;
      resolvedPhone = fb.phoneNumber;
      providers.push('phone');
    }
    if (method === 'google') {
      if (!fb.email) throw ApiError.badRequest('Google did not return an email address');
      resolvedEmail = fb.email;
      emailVerified = fb.emailVerified;
      providers.push('google');
    } else if (method === 'phone' && !fb.phoneNumber) {
      throw ApiError.badRequest('Phone verification failed. Request a new code.');
    }
  } else if (req.body.verificationToken) {
    const proof = readSignupProof(req.body.verificationToken);
    if (proof.channel === 'email') {
      resolvedEmail = proof.email;
      emailVerified = true;
      providers.push('email');
    } else if (proof.channel === 'phone') {
      resolvedPhone = proof.phone;
      phoneVerified = true;
      providers.push('phone');
    }
  } else {
    throw ApiError.badRequest('Verify your phone or email before creating an account');
  }

  if (method === 'phone' && !phoneVerified) throw ApiError.badRequest('Verify your phone number first');
  if (method === 'email' && !emailVerified) throw ApiError.badRequest('Verify your email first');
  if (!resolvedEmail && !resolvedPhone) throw ApiError.badRequest('Verify a phone number or email first');
  if (resolvedPhone && !isGhanaMobile(resolvedPhone) && method !== 'google') {
    throw ApiError.badRequest('Enter a valid Ghana phone number');
  }

  let password = req.body.password;
  if (method === 'google' && (!password || String(password).length < 4)) {
    password = crypto.randomBytes(24).toString('base64url');
  }
  if (!password || String(password).length < 4) throw ApiError.badRequest('Password must be at least 4 characters');

  await assertContactFree({ email: resolvedEmail, phone: resolvedPhone, firebaseUid });

  const user = await User.create({
    name,
    email: resolvedEmail || undefined,
    password,
    phone: resolvedPhone || undefined,
    role: 'customer',
    accountType: 'seeker',
    emailVerified,
    phoneVerified,
    firebaseUid,
    authProviders: uniqueProviders(providers),
    vendorProfile: null,
  });

  if (resolvedEmail && !emailVerified) {
    const verifyRaw = user.createEmailVerifyToken();
    await user.save();
    await notify.emailVerification(user, `${env.webUrl}/verify-email?token=${verifyRaw}`).catch(() => {});
  }

  res.status(201).json({
    user,
    token: signToken(user),
    message: 'Home seeker account created.',
  });
}

async function authenticate(identifier, password) {
  if (!identifier || !password) throw ApiError.badRequest('Email or phone and password are required');
  const raw = String(identifier).trim();
  const phone = toE164Ghana(raw);
  const user = raw.includes('@')
    ? await User.findOne({ email: raw.toLowerCase() }).select('+password')
    : await User.findOne(phone ? { phone } : { email: raw.toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) throw ApiError.unauthorized('Invalid email or password');
  if (!user.isActive) throw ApiError.forbidden('This account has been disabled');
  user.lastLoginAt = new Date();
  await user.save();
  return user;
}

export async function login(req, res) {
  const user = await authenticate(req.body.email || req.body.identifier, req.body.password);
  res.json({ user, token: signToken(user) });
}

export async function adminLogin(req, res) {
  const user = await authenticate(req.body.email || req.body.identifier, req.body.password);
  if (user.role !== 'admin') throw ApiError.forbidden('Admin access required');
  if (!user.staffRole) {
    user.staffRole = 'super_admin';
    user.permissions = effectivePermissions({ ...user.toObject(), staffRole: 'super_admin' });
    await user.save();
  }
  const payload = user.toJSON();
  payload.permissions = effectivePermissions(user);
  res.json({ user: payload, token: signToken(user), catalog: permissionCatalog() });
}

export async function me(req, res) {
  if (req.user.role === 'admin' && !req.user.staffRole) {
    req.user.staffRole = 'super_admin';
    await req.user.save();
  }
  const user = await req.user.populate({
    path: 'vendorProfile',
    select: 'shopName slug status badge logo wallet rating reviewCount',
  });
  const payload = user.toJSON();
  if (user.role === 'admin') {
    payload.permissions = effectivePermissions(user);
    payload.staffRole = user.staffRole || 'super_admin';
  }
  res.json({ user: payload });
}

export async function updateMe(req, res) {
  const allowed = ['name', 'phone', 'addresses'];
  for (const key of allowed) if (req.body[key] !== undefined) req.user[key] = req.body[key];
  await req.user.save();
  res.json({ user: req.user });
}

export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  if (!newPassword || newPassword.length < 4) throw ApiError.badRequest('New password must be at least 4 characters');
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword || ''))) throw ApiError.badRequest('Current password is incorrect');
  user.password = newPassword;
  await user.save();
  res.json({ message: 'Password updated' });
}

export async function forgotPassword(req, res) {
  const email = String(req.body.email || '').toLowerCase().trim();
  if (!email) throw ApiError.badRequest('Email is required');
  const user = await User.findOne({ email });
  // Always return OK to avoid account enumeration
  if (!user) {
    return res.json({ message: 'If that account exists, a reset link has been sent.' });
  }
  const raw = user.createPasswordResetToken();
  await user.save({ validateBeforeSave: false });
  const resetUrl = `${env.webUrl}/reset-password?token=${raw}`;
  await notify.passwordReset(user, resetUrl).catch((err) => console.error('Reset email failed:', err.message));
  res.json({ message: 'If that account exists, a reset link has been sent.' });
}

export async function resetPassword(req, res) {
  const { token, password } = req.body;
  if (!token || !password) throw ApiError.badRequest('Token and new password are required');
  if (password.length < 4) throw ApiError.badRequest('Password must be at least 4 characters');
  const hashed = crypto.createHash('sha256').update(String(token)).digest('hex');
  const user = await User.findOne({
    resetPasswordToken: hashed,
    resetPasswordExpires: { $gt: new Date() },
  }).select('+password +resetPasswordToken +resetPasswordExpires');
  if (!user) throw ApiError.badRequest('Reset link is invalid or has expired');
  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();
  res.json({ message: 'Password updated. You can sign in now.', token: signToken(user), user });
}

export async function verifyEmail(req, res) {
  const token = req.body.token || req.query.token;
  if (!token) throw ApiError.badRequest('Verification token is required');
  const hashed = crypto.createHash('sha256').update(String(token)).digest('hex');
  const user = await User.findOne({
    emailVerifyToken: hashed,
    emailVerifyExpires: { $gt: new Date() },
  }).select('+emailVerifyToken +emailVerifyExpires');
  if (!user) throw ApiError.badRequest('Verification link is invalid or has expired');
  user.emailVerified = true;
  user.emailVerifyToken = undefined;
  user.emailVerifyExpires = undefined;
  await user.save();
  res.json({ message: 'Email verified', user });
}

export async function resendVerification(req, res) {
  const user = await User.findById(req.user._id);
  if (user.emailVerified) return res.json({ message: 'Email already verified' });
  const raw = user.createEmailVerifyToken();
  await user.save({ validateBeforeSave: false });
  await notify.emailVerification(user, `${env.webUrl}/verify-email?token=${raw}`);
  res.json({ message: 'Verification email sent' });
}

export async function registerPushToken(req, res) {
  const token = String(req.body.token || '').trim();
  if (!token) throw ApiError.badRequest('FCM token is required');
  await User.findByIdAndUpdate(req.user._id, { $addToSet: { fcmTokens: token } });
  res.json({ message: 'Push token saved' });
}
