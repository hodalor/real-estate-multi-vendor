import mongoose from 'mongoose';

/** Viewing appointment / inquiry statuses — owners accept or decline availability. */
export const INQUIRY_STATUSES = [
  'pending',
  'proposed',
  'accepted',
  'declined',
  'completed',
  'cancelled',
  // legacy aliases kept readable in old rows
  'new',
  'contacted',
  'viewing_scheduled',
  'closed',
];

const inquirySchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    message: { type: String, default: '', maxlength: 2000 },
    phone: String,
    email: String,
    /** Requested viewing date & time (required on create via controller) */
    preferredViewingAt: { type: Date, index: true },
    /** Optional counter-proposal from the lister */
    proposedViewingAt: Date,
    offerAmount: { type: Number, min: 0 },
    status: { type: String, enum: INQUIRY_STATUSES, default: 'pending', index: true },
    vendorNote: String,
    decidedAt: Date,
    closedAt: Date,
  },
  { timestamps: true }
);

inquirySchema.index({ vendor: 1, status: 1, preferredViewingAt: 1 });
inquirySchema.index({ customer: 1, createdAt: -1 });

export default mongoose.model('Inquiry', inquirySchema);
