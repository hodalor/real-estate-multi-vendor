import mongoose from 'mongoose';

const savedSearchSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, trim: true, default: '' },
    query: {
      q: String,
      region: String,
      city: String,
      suburb: String,
      listingType: String,
      category: String,
      minPrice: Number,
      maxPrice: Number,
      bedrooms: Number,
    },
    emailAlerts: { type: Boolean, default: true },
    lastAlertedAt: Date,
    lastMatchCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

savedSearchSchema.index({ user: 1, createdAt: -1 });

export default mongoose.model('SavedSearch', savedSearchSchema);
