import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { ALL_PERMISSIONS } from '../constants/permissions.js';

const addressSchema = new mongoose.Schema(
  {
    label: { type: String, default: 'Home' },
    fullName: String,
    phone: String,
    region: String,
    city: String,
    street: String,
    landmark: String,
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const STAFF_ROLE_IDS = ['super_admin', 'operations', 'catalog', 'vendor_ops', 'finance', 'support', 'custom'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    accountType: { type: String, enum: ['seeker', 'lister'], default: 'seeker' },
    phoneVerified: { type: Boolean, default: false },
    firebaseUid: { type: String, trim: true, unique: true, sparse: true },
    authProviders: { type: [{ type: String, enum: ['password', 'phone', 'google', 'email'] }], default: ['password'] },
    password: { type: String, required: true, minlength: 4, select: false },
    role: { type: String, enum: ['customer', 'vendor', 'admin'], default: 'customer' },
    staffRole: {
      type: String,
      enum: STAFF_ROLE_IDS,
      default: undefined,
    },
    permissions: {
      type: [{ type: String, enum: ALL_PERMISSIONS }],
      default: undefined,
    },
    vendorProfile: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', default: null },
    addresses: [addressSchema],
    wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    fcmTokens: [{ type: String }],
    emailVerified: { type: Boolean, default: false },
    emailVerifyToken: { type: String, select: false },
    emailVerifyExpires: { type: Date, select: false },
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
    isActive: { type: Boolean, default: true },
    lastLoginAt: Date,
  },
  { timestamps: true }
);

userSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: 'string', $gt: '' } } }
);

userSchema.pre('validate', function () {
  if (!this.phone) this.phone = undefined;
  if (!this.email) this.email = undefined;
  if (!this.firebaseUid) this.firebaseUid = undefined;
  if (!this.email && !this.phone) {
    this.invalidate('email', 'Email or phone is required');
  }
});

userSchema.pre('save', async function () {
  if (this.role === 'admin' && !this.staffRole) {
    this.staffRole = 'super_admin';
  }
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.createPasswordResetToken = function () {
  const raw = crypto.randomBytes(32).toString('hex');
  this.resetPasswordToken = crypto.createHash('sha256').update(raw).digest('hex');
  this.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000);
  return raw;
};

userSchema.methods.createEmailVerifyToken = function () {
  const raw = crypto.randomBytes(32).toString('hex');
  this.emailVerifyToken = crypto.createHash('sha256').update(raw).digest('hex');
  this.emailVerifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return raw;
};

userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.__v;
  delete obj.resetPasswordToken;
  delete obj.resetPasswordExpires;
  delete obj.emailVerifyToken;
  delete obj.emailVerifyExpires;
  return obj;
};

export default mongoose.model('User', userSchema);
