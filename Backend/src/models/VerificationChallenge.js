import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    channel: { type: String, enum: ['email', 'phone'], required: true },
    target: { type: String, required: true, trim: true, lowercase: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    expiresAt: { type: Date, required: true },
    consumedAt: Date,
  },
  { timestamps: true }
);

schema.index({ channel: 1, target: 1, consumedAt: 1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('VerificationChallenge', schema);
