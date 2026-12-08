import crypto from 'node:crypto';
import User from '../models/User.js';
import { signToken } from '../middleware/auth.js';
import { ApiError } from '../utils/ApiError.js';
import { effectivePermissions, permissionCatalog } from '../constants/permissions.js';
import { notify } from '../services/notify.js';
import { env } from '../config/env.js';

export async function register(req, res) {
  const { name, email, password, phone } = req.body;
  if (!name || !email || !password) throw ApiError.badRequest('Name, email and password are required');
  if (password.length < 4) throw ApiError.badRequest('Password must be at least 4 characters');

  const exists = await User.findOne({ email: email.toLowerCase() });
  if (exists) throw new ApiError(409, 'An account with this email already exists');

  const user = await User.create({ name, email, password, phone, role: 'customer' });
  const verifyRaw = user.createEmailVerifyToken();
  await user.save();
  const verifyUrl = `${env.webUrl}/verify-email?token=${verifyRaw}`;
  await notify.emailVerification(user, verifyUrl).catch(() => {});

  res.status(201).json({ user, token: signToken(user), message: 'Account created. Check your email to verify.' });
}

async function authenticate(email, password) {
  if (!email || !password) throw ApiError.badRequest('Email and password are required');
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) throw ApiError.unauthorized('Invalid email or password');
  if (!user.isActive) throw ApiError.forbidden('This account has been disabled');
  user.lastLoginAt = new Date();
  await user.save();
  return user;
}

export async function login(req, res) {
  const user = await authenticate(req.body.email, req.body.password);
  res.json({ user, token: signToken(user) });
}

export async function adminLogin(req, res) {
  const user = await authenticate(req.body.email, req.body.password);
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
