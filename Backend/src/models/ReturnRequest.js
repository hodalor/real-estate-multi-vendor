import mongoose from 'mongoose';

export const RETURN_STATUSES = ['requested', 'approved', 'rejected', 'received', 'refunded', 'closed'];

const returnSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reason: { type: String, required: true, maxlength: 500 },
    details: { type: String, maxlength: 3000 },
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
        name: String,
        quantity: Number,
        price: Number,
      },
    ],
    status: { type: String, enum: RETURN_STATUSES, default: 'requested', index: true },
    refundAmount: { type: Number, default: 0 },
    refundReference: String,
    adminNote: String,
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: Date,
  },
  { timestamps: true }
);

export default mongoose.model('ReturnRequest', returnSchema);
