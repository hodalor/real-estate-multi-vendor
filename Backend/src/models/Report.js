import mongoose from 'mongoose';

export const REPORT_REASONS = [
  'fake_listing',
  'wrong_price',
  'already_sold',
  'wrong_location',
  'offensive',
  'scam',
  'duplicate',
  'other',
];

const reportSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reason: { type: String, enum: REPORT_REASONS, required: true },
    details: { type: String, default: '', maxlength: 2000 },
    status: { type: String, enum: ['open', 'reviewed', 'dismissed', 'actioned'], default: 'open', index: true },
    adminNote: String,
    reviewedAt: Date,
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

reportSchema.index({ product: 1, reporter: 1 }, { unique: true });

export default mongoose.model('Report', reportSchema);
