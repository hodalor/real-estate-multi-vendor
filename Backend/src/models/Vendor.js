import mongoose from 'mongoose';
import slugify from 'slugify';

export const VENDOR_STATUSES = ['pending', 'approved', 'rejected', 'suspended'];
export const KYC_STATUSES = ['not_submitted', 'pending', 'verified', 'rejected'];
export const BADGE_TIERS = ['none', 'verified', 'gold', 'forest']; // red → gold → green forest

const documentSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: [
        'business_registration',
        'proof_of_address',
        'national_id',
        'tax_certificate',
        'bank_statement',
        'other',
      ],
      required: true,
    },
    label: String,
    url: { type: String, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const bankSchema = new mongoose.Schema(
  {
    accountName: String,
    bankName: String,
    accountNumber: String,
    branch: String,
    momoNetwork: String,
    momoNumber: String,
    preferredPayout: { type: String, enum: ['bank', 'momo'], default: 'momo' },
  },
  { _id: false }
);

const vendorSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    shopName: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, index: true },
    tagline: { type: String, trim: true, default: '' },
    about: { type: String, default: '' },
    logo: String,
    coverImage: String,
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    whatsapp: String,
    region: String,
    city: String,
    address: String,
    businessType: {
      type: String,
      enum: ['home_owner', 'agency'],
      default: 'home_owner',
    },
    businessName: String,
    registrationNumber: String,
    documents: [documentSchema],
    bank: bankSchema,
    status: { type: String, enum: VENDOR_STATUSES, default: 'pending', index: true },
    // KYC docs are optional at signup; verified checkmark only after admin reviews uploaded docs
    kycStatus: { type: String, enum: KYC_STATUSES, default: 'not_submitted', index: true },
    kycRejectionReason: String,
    kycReviewedAt: Date,
    kycReviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rejectionReason: String,
    approvedAt: Date,
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    /** Vendor-ops assignee */
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    assignedAt: Date,
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    // Badge ladder: verified (red) after KYC docs approved; gold & forest awarded by admin on performance
    badge: { type: String, enum: BADGE_TIERS, default: 'none', index: true },
    badgeUpdatedAt: Date,
    badgeNote: String,
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0 },
    soldCount: { type: Number, default: 0 },
    // Wallet / escrow ledger (GHS)
    wallet: {
      pendingBalance: { type: Number, default: 0 }, // held until buyer confirms receipt
      availableBalance: { type: Number, default: 0 }, // ready to withdraw
      lifetimeEarnings: { type: Number, default: 0 },
      lifetimeCommission: { type: Number, default: 0 },
      lifetimeWithdrawn: { type: Number, default: 0 },
    },
    stats: {
      ordersReceived: { type: Number, default: 0 },
      ordersCompleted: { type: Number, default: 0 },
      ordersCancelled: { type: Number, default: 0 },
      avgProcessingHours: { type: Number, default: 0 },
      remindersSent: { type: Number, default: 0 },
    },
    isActive: { type: Boolean, default: true },
    lastReminderAt: Date,
  },
  { timestamps: true }
);

vendorSchema.index({ shopName: 'text', about: 'text', city: 'text' });
vendorSchema.index({ status: 1, badge: 1 });

vendorSchema.pre('validate', function () {
  if (this.isModified('shopName') || !this.slug) {
    const suffix = Math.random().toString(36).slice(2, 6);
    this.slug = `${slugify(this.shopName, { lower: true, strict: true })}-${suffix}`;
  }
});

vendorSchema.virtual('isVerified').get(function () {
  return this.status === 'approved' && ['verified', 'gold', 'forest'].includes(this.badge);
});

vendorSchema.set('toJSON', { virtuals: true });
vendorSchema.set('toObject', { virtuals: true });

export default mongoose.model('Vendor', vendorSchema);
