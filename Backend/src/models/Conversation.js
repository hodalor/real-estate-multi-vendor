import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    lister: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', index: true },
    lastMessage: { type: String, default: '' },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    lastSender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    unreadBuyer: { type: Number, default: 0, min: 0 },
    unreadLister: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

conversationSchema.index({ buyer: 1, lister: 1, product: 1 }, { unique: true });

export default mongoose.model('Conversation', conversationSchema);
