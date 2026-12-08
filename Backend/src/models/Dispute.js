import mongoose from 'mongoose';

export const DISPUTE_OPEN_STATUSES = ['open', 'under_review'];
export const DISPUTE_ALL_STATUSES = ['open', 'under_review', 'resolved_buyer', 'resolved_vendor', 'closed'];

const disputeSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', index: true },
    openedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, required: true, maxlength: 500 },
    details: { type: String, maxlength: 3000 },
    status: { type: String, enum: DISPUTE_ALL_STATUSES, default: 'open', index: true },
    resolution: String,
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: Date,
    evidenceUrls: [String],
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    assignedAt: Date,
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.model('Dispute', disputeSchema);
