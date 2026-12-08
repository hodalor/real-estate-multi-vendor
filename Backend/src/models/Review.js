import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ['product', 'vendor'], default: 'product', index: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', index: true },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', index: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, trim: true, maxlength: 120 },
    comment: { type: String, trim: true, maxlength: 2000 },
    isVisible: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// One product review per customer
reviewSchema.index(
  { product: 1, customer: 1 },
  { unique: true, partialFilterExpression: { kind: 'product', product: { $type: 'objectId' } } }
);
// One vendor-shop review per customer
reviewSchema.index(
  { vendor: 1, customer: 1, kind: 1 },
  { unique: true, partialFilterExpression: { kind: 'vendor' } }
);

export default mongoose.model('Review', reviewSchema);
