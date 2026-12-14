import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { effectivePermissions, hasPermission } from '../constants/permissions.js';

export function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

async function resolveUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(payload.id);
    return user && user.isActive ? user : null;
  } catch {
    return null;
  }
}

export async function protect(req, _res, next) {
  const user = await resolveUser(req);
  if (!user) throw ApiError.unauthorized();
  req.user = user;
  next();
}

export async function optionalAuth(req, _res, next) {
  req.user = await resolveUser(req);
  next();
}

/** Any admin-console staff user (role === admin) */
export function adminOnly(req, _res, next) {
  if (req.user?.role !== 'admin') throw ApiError.forbidden('Admin access required');
  next();
}

export function requirePermission(...permissions) {
  return (req, _res, next) => {
    if (req.user?.role !== 'admin') throw ApiError.forbidden('Admin access required');
    const ok = permissions.some((p) => hasPermission(req.user, p));
    if (!ok) throw ApiError.forbidden('You do not have permission for this action');
    next();
  };
}

export function attachEffectivePermissions(req, _res, next) {
  if (req.user?.role === 'admin') {
    req.permissions = effectivePermissions(req.user);
  }
  next();
}

export function vendorOnly(req, _res, next) {
  // Role may still be "customer" until the next /auth/me refresh after approval;
  // loadVendor enforces an approved/active lister profile.
  if (req.user?.role !== 'vendor' && req.user?.role !== 'admin' && !req.user?.vendorProfile) {
    throw ApiError.forbidden('Lister access required');
  }
  next();
}

export async function loadVendor(req, _res, next) {
  if (req.user?.role === 'admin' && req.query.asVendor) {
    const Vendor = (await import('../models/Vendor.js')).default;
    req.vendor = await Vendor.findById(req.query.asVendor);
    if (!req.vendor) throw ApiError.notFound('Vendor not found');
    return next();
  }
  if (!req.user?.vendorProfile) throw ApiError.forbidden('No lister profile linked to this account');
  const Vendor = (await import('../models/Vendor.js')).default;
  const User = (await import('../models/User.js')).default;
  req.vendor = await Vendor.findById(req.user.vendorProfile);
  if (!req.vendor) throw ApiError.forbidden('Lister profile not found');
  if (req.vendor.status === 'suspended') throw ApiError.forbidden('Your listing account is suspended');
  if (req.vendor.status === 'approved' && req.user.role !== 'vendor' && req.user.role !== 'admin') {
    // Heal stale role after admin approval so JWT sessions keep working
    await User.findByIdAndUpdate(req.user._id, {
      role: 'vendor',
      accountType: 'lister',
      vendorProfile: req.vendor._id,
    });
    req.user.role = 'vendor';
  }
  if (req.vendor.status !== 'approved' && req.user.role !== 'admin') {
    throw ApiError.forbidden('Your listing account is not approved yet');
  }
  next();
}
