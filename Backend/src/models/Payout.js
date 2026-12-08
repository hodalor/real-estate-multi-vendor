import mongoose from 'mongoose';

export const PAYOUT_STATUSES = ['requested', 'processing', 'paid', 'rejected', 'cancelled'];

const payoutSchema = new mongoose.Schema(
  {
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    status: { type: String, enum: PAYOUT_STATUSES, default: 'requested', index: true },
    method: { type: String, enum: ['bank', 'momo'], default: 'momo' },
    destination: {
      accountName: String,
      bankName: String,
      accountNumber: String,
      momoNetwork: String,
      momoNumber: String,
    },
    note: String,
    adminNote: String,
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    processedAt: Date,
    proofUrl: String,
    // Paystack transfer
    transfer: {
      recipientCode: String,
      transferCode: String,
      reference: String,
      status: String,
      raw: mongoose.Schema.Types.Mixed,
    },
  },
  { timestamps: true }
);

export default mongoose.model('Payout', payoutSchema);
