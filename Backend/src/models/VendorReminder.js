import mongoose from 'mongoose';

const reminderSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    sentBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    message: { type: String, required: true, maxlength: 1000 },
    channel: { type: String, enum: ['in_app', 'email', 'sms'], default: 'in_app' },
  },
  { timestamps: true }
);

export default mongoose.model('VendorReminder', reminderSchema);
