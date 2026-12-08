import User from '../models/User.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Vendor from '../models/Vendor.js';
import Dispute from '../models/Dispute.js';
import { ApiError, paginate } from '../utils/ApiError.js';
import {
  ALL_PERMISSIONS,
  STAFF_ROLES,
  permissionCatalog,
  permissionsForStaffRole,
  effectivePermissions,
  hasPermission,
} from '../constants/permissions.js';

const STAFF_ROLE_IDS = STAFF_ROLES.map((r) => r.id);

function serializeStaff(user) {
  const json = user.toJSON ? user.toJSON() : user;
  return {
    ...json,
    permissions: effectivePermissions(user),
  };
}

export async function permissionMeta(_req, res) {
  res.json(permissionCatalog());
}

export async function listStaff(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = { role: 'admin' };
  if (req.query.staffRole) filter.staffRole = req.query.staffRole;
  if (req.query.q) {
    const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  if (req.query.active === 'true') filter.isActive = true;
  if (req.query.active === 'false') filter.isActive = false;

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  res.json({
    users: users.map(serializeStaff),
    total,
    page,
    pages: Math.ceil(total / limit),
    staffRoles: STAFF_ROLES,
  });
}

export async function getStaff(req, res) {
  const user = await User.findOne({ _id: req.params.id, role: 'admin' });
  if (!user) throw ApiError.notFound('Staff user not found');
  res.json({
    user: serializeStaff(user),
    catalog: permissionCatalog(),
  });
}

export async function createStaff(req, res) {
  const { name, email, password, phone, staffRole = 'custom', permissions } = req.body;
  if (!name || !email || !password) throw ApiError.badRequest('Name, email and password are required');
  if (password.length < 4) throw ApiError.badRequest('Password must be at least 4 characters');
  if (!STAFF_ROLE_IDS.includes(staffRole)) throw ApiError.badRequest('Invalid staff role');

  const exists = await User.findOne({ email: String(email).toLowerCase() });
  if (exists) throw new ApiError(409, 'An account with this email already exists');

  let perms =
    Array.isArray(permissions) && permissions.length
      ? permissions.filter((p) => ALL_PERMISSIONS.includes(p))
      : permissionsForStaffRole(staffRole);
  if (staffRole === 'super_admin') perms = [...ALL_PERMISSIONS];

  const user = await User.create({
    name,
    email,
    password,
    phone,
    role: 'admin',
    staffRole,
    permissions: perms,
  });

  res.status(201).json({ user: serializeStaff(user) });
}

export async function updateStaff(req, res) {
  const user = await User.findOne({ _id: req.params.id, role: 'admin' });
  if (!user) throw ApiError.notFound('Staff user not found');

  // Prevent locking yourself out of user management
  if (String(user._id) === String(req.user._id) && req.body.isActive === false) {
    throw ApiError.badRequest('You cannot deactivate your own account');
  }

  const { name, phone, staffRole, permissions, isActive, password } = req.body;

  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;
  if (typeof isActive === 'boolean') user.isActive = isActive;

  if (staffRole !== undefined) {
    if (!STAFF_ROLE_IDS.includes(staffRole)) throw ApiError.badRequest('Invalid staff role');
    user.staffRole = staffRole;
    // Applying a preset fills permissions unless explicit permissions are sent in same request
    if (permissions === undefined) {
      user.permissions = permissionsForStaffRole(staffRole);
    }
  }

  if (permissions !== undefined) {
    if (!Array.isArray(permissions)) throw ApiError.badRequest('permissions must be an array');
    const cleaned = [...new Set(permissions.filter((p) => ALL_PERMISSIONS.includes(p)))];
    if (user.staffRole === 'super_admin' || staffRole === 'super_admin') {
      user.permissions = [...ALL_PERMISSIONS];
      user.staffRole = 'super_admin';
    } else {
      user.permissions = cleaned;
      // If they customized away from a preset, keep role label unless switching to custom
      if (staffRole === undefined && user.staffRole !== 'custom') {
        const preset = permissionsForStaffRole(user.staffRole).slice().sort().join(',');
        const next = cleaned.slice().sort().join(',');
        if (preset !== next) user.staffRole = 'custom';
      }
    }
  }

  if (password) {
    if (password.length < 4) throw ApiError.badRequest('Password must be at least 4 characters');
    user.password = password;
  }

  // Last super_admin with users.manage cannot strip own users.manage
  if (String(user._id) === String(req.user._id)) {
    const next = effectivePermissions(user);
    if (!next.includes('users.manage')) {
      throw ApiError.badRequest('You cannot remove your own Staff users → Manage permission');
    }
  }

  await user.save();
  res.json({ user: serializeStaff(user) });
}

export async function listAssignableStaff(req, res) {
  const users = await User.find({ role: 'admin', isActive: true })
    .select('name email staffRole permissions')
    .sort({ name: 1 });
  res.json({
    users: users.map((u) => ({
      _id: u._id,
      name: u.name,
      email: u.email,
      staffRole: u.staffRole,
      permissions: effectivePermissions(u),
    })),
  });
}

async function assignEntity({ Model, id, assigneeId, assigner, assignPerm, viewAllPerm }) {
  if (!hasPermission(assigner, assignPerm) && !hasPermission(assigner, viewAllPerm)) {
    throw ApiError.forbidden('You cannot assign this case');
  }
  const doc = await Model.findById(id);
  if (!doc) throw ApiError.notFound('Case not found');

  if (!assigneeId) {
    doc.assignedTo = undefined;
    doc.assignedAt = undefined;
    doc.assignedBy = undefined;
    await doc.save();
    return doc;
  }

  const assignee = await User.findOne({ _id: assigneeId, role: 'admin', isActive: true });
  if (!assignee) throw ApiError.badRequest('Assignee must be an active staff user');

  doc.assignedTo = assignee._id;
  doc.assignedAt = new Date();
  doc.assignedBy = assigner._id;
  await doc.save();
  return doc;
}

export async function assignOrder(req, res) {
  const order = await assignEntity({
    Model: Order,
    id: req.params.id,
    assigneeId: req.body.assignedTo,
    assigner: req.user,
    assignPerm: 'orders.assign',
    viewAllPerm: 'orders.view_all',
  });
  await order.populate('assignedTo', 'name email staffRole');
  res.json({ order });
}

export async function assignProduct(req, res) {
  const product = await assignEntity({
    Model: Product,
    id: req.params.id,
    assigneeId: req.body.assignedTo,
    assigner: req.user,
    assignPerm: 'moderation.assign',
    viewAllPerm: 'moderation.view_all',
  });
  await product.populate('assignedTo', 'name email staffRole');
  res.json({ product });
}

export async function assignVendor(req, res) {
  const vendor = await assignEntity({
    Model: Vendor,
    id: req.params.id,
    assigneeId: req.body.assignedTo,
    assigner: req.user,
    assignPerm: 'vendors.assign',
    viewAllPerm: 'vendors.view_all',
  });
  await vendor.populate('assignedTo', 'name email staffRole');
  res.json({ vendor });
}

export async function assignDispute(req, res) {
  const dispute = await assignEntity({
    Model: Dispute,
    id: req.params.id,
    assigneeId: req.body.assignedTo,
    assigner: req.user,
    assignPerm: 'disputes.assign',
    viewAllPerm: 'disputes.view_all',
  });
  await dispute.populate('assignedTo', 'name email staffRole');
  res.json({ dispute });
}
