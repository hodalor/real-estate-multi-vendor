import mongoose from 'mongoose';

export const BOOST_STATUSES = ['pending_payment', 'pending_review', 'active', 'expired', 'rejected', 'cancelled'];
export const BOOST_CHANNELS = ['online', 'manual'];

const boostSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    days: { type: Number, required: true, min: 1, max: 90 },
    dailyRate: { type: Number, required: true, min: 0 },
    amount: { type: Number, required: true, min: 0 },
    channel: { type: String, enum: BOOST_CHANNELS, default: 'online' },
    status: { type: String, enum: BOOST_STATUSES, default: 'pending_payment', index: true },
    // Online payment (Paystack)
    payment: {
      reference: { type: String, index: true, sparse: true },
      authorizationUrl: String,
      paidAt: Date,
      amountPaid: Number,
      gatewayChannel: String,
    },
    // Manual / cash / offline
    manual: {
      payerName: String,
      payerPhone: String,
      method: { type: String, enum: ['cash', 'momo', 'bank_transfer', 'other'], default: 'cash' },
      note: String,
      proofUrl: String, // POP uploaded by vendor
      adminProofUrl: String, // POP confirmed/uploaded by admin
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      reviewedAt: Date,
      reviewNote: String,
    },
    startsAt: Date,
    endsAt: Date,
    rejectionReason: String,
  },
  { timestamps: true }
);

boostSchema.index({ status: 1, endsAt: 1 });
boostSchema.index({ product: 1, status: 1 });

export default mongoose.model('Boost', boostSchema);
