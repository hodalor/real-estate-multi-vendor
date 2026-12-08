import mongoose from 'mongoose';
import slugify from 'slugify';

export const CATEGORY_STATUSES = ['pending', 'approved', 'rejected'];

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, index: true },
    description: String,
    image: String,
    icon: String,
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    // User-proposed categories require admin approval before public use
    status: { type: String, enum: CATEGORY_STATUSES, default: 'approved', index: true },
    proposedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rejectionReason: String,
    approvedAt: Date,
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

categorySchema.index({ name: 1, status: 1 });

categorySchema.pre('validate', function () {
  if (this.isModified('name') || !this.slug) {
    const base = slugify(this.name, { lower: true, strict: true }) || 'category';
    const suffix = this.status === 'pending' ? `-${Math.random().toString(36).slice(2, 6)}` : '';
    this.slug = `${base}${suffix}`;
  }
});

export default mongoose.model('Category', categorySchema);
