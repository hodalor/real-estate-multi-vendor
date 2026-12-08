import mongoose from 'mongoose';

export const ORDER_STATUSES = [
  'awaiting_payment',
  'pending',
  'confirmed',
  'processing',
  'ready_for_pickup', // vendor heading to / dropping at hub
  'at_hub', // hub staff received goods
  'shipped',
  'delivered',
  'receipt_confirmed',
  'cancelled',
  'disputed',
];
export const PAYMENT_METHODS = ['cash_on_delivery', 'mobile_money', 'card'];
export const PAYMENT_STATUSES = ['unpaid', 'paid', 'refunded', 'held_in_escrow', 'released'];
export const FULFILLMENT_MODES = ['direct_to_vendor', 'hub_delivery'];
export const ESCROW_STATUSES = ['none', 'held', 'released', 'refunded'];
export const DISPUTE_STATUSES = ['none', 'open', 'resolved_buyer', 'resolved_vendor', 'closed'];

const componentSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    name: String,
    image: String,
    quantity: Number,
  },
  { _id: false }
);

const orderItemSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ['product', 'combo'], default: 'product' },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    combo: { type: mongoose.Schema.Types.ObjectId, ref: 'Combo' },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' },
    name: String,
    image: String,
    price: Number,
    costPrice: Number,
    quantity: { type: Number, min: 1 },
    components: [componentSchema],
    lineTotal: Number,
    commissionRate: Number,
    commissionAmount: Number,
    vendorEarns: Number,
    escrowStatus: { type: String, enum: ESCROW_STATUSES, default: 'none' },
    releasedAt: Date,
  },
  { _id: false }
);

const statusEventSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ORDER_STATUSES },
    note: String,
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const hubSnapshotSchema = new mongoose.Schema(
  {
    name: String,
    region: String,
    city: String,
    address: String,
    phone: String,
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, unique: true, index: true },
    // Multi-vendor checkout: one payment group → one Order per vendor
    groupId: { type: String, index: true },
    groupNumber: { type: String, index: true },
    isGroupPrimary: { type: Boolean, default: false }, // holds payment + delivery fee
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    vendors: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' }],
    primaryVendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', index: true },
    items: { type: [orderItemSchema], validate: (v) => v.length > 0 },
    shippingAddress: {
      fullName: { type: String, required: true },
      phone: { type: String, required: true },
      email: String,
      region: { type: String, required: true },
      city: { type: String, required: true },
      street: { type: String, required: true },
      landmark: String,
    },
    // Masked contact shown to vendor when shareCustomerContact is false
    maskedPhone: String,
    fulfillmentMode: { type: String, enum: FULFILLMENT_MODES, default: 'hub_delivery' },
    shareCustomerContact: { type: Boolean, default: false },
    hub: hubSnapshotSchema,
    hubSelectedAt: Date,
    hubReceivedAt: Date,
    hubReceivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    subtotal: { type: Number, required: true },
    deliveryFee: { type: Number, default: 0 },
    commissionTotal: { type: Number, default: 0 },
    vendorPayoutTotal: { type: Number, default: 0 },
    total: { type: Number, required: true },
    groupTotal: Number, // full checkout total (on primary only)
    paymentMethod: { type: String, enum: PAYMENT_METHODS, default: 'cash_on_delivery' },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'unpaid' },
    paidAt: Date,
    payment: {
      channel: String,
      reference: { type: String, index: true, sparse: true },
      authorizationUrl: String,
      expiresAt: Date,
      attempts: { type: Number, default: 0 },
      gatewayChannel: String,
      amountPaid: Number,
      refund: {
        amount: Number,
        reference: String,
        at: Date,
        raw: mongoose.Schema.Types.Mixed,
      },
    },
    tracking: {
      carrier: String,
      trackingNumber: String,
      trackingUrl: String,
      updatedAt: Date,
    },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending' },
    statusHistory: [statusEventSchema],
    notes: String,
    vendorNotes: String,
    channel: { type: String, enum: ['web', 'mobile', 'admin'], default: 'web' },
    deliveredAt: Date,
    receiptConfirmedAt: Date,
    receiptConfirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    escrowReleasedAt: Date,
    lastVendorReminderAt: Date,
    reminderCount: { type: Number, default: 0 },
    slaDeadlineAt: Date,
    disputeStatus: { type: String, enum: DISPUTE_STATUSES, default: 'none' },
    disputeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispute' },
    /** Ops staff assignee (OR queue) */
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    assignedAt: Date,
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

orderSchema.index({ groupId: 1, primaryVendor: 1 });
orderSchema.index({ status: 1, slaDeadlineAt: 1 });

orderSchema.pre('validate', function () {
  if (!this.orderNumber) {
    const date = new Date().toISOString().slice(2, 10).replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    this.orderNumber = `NB-${date}-${rand}`;
  }
  if (this.shippingAddress?.phone && !this.maskedPhone) {
    const p = String(this.shippingAddress.phone).replace(/\s/g, '');
    this.maskedPhone = p.length > 4 ? `${p.slice(0, 3)}****${p.slice(-2)}` : '****';
  }
});

export default mongoose.model('Order', orderSchema);
