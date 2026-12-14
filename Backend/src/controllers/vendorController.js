import Vendor, { BADGE_TIERS, VENDOR_STATUSES } from '../models/Vendor.js';
import User from '../models/User.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import Payout from '../models/Payout.js';
import VendorReminder from '../models/VendorReminder.js';
import { ApiError, paginate } from '../utils/ApiError.js';
import { getSettings } from '../services/settings.js';
import { releaseEscrowForOrder } from '../services/escrow.js';

const PUBLIC_VENDOR = '-documents -bank.accountNumber -bank.momoNumber -rejectionReason';

/** Apply to become a lister (home owner or agency). */
export async function applyVendor(req, res) {
  const existing = await Vendor.findOne({ user: req.user._id });
  if (existing) {
    if (existing.status === 'rejected') {
      const body = pickApplyBody(req.body);
      Object.assign(existing, body, {
        status: 'pending',
        rejectionReason: undefined,
        kycStatus: body.documents?.length ? 'pending' : existing.kycStatus || 'not_submitted',
      });
      await existing.save();
      return res.json({ vendor: existing, message: 'Lister application resubmitted for review' });
    }
    throw ApiError.badRequest(`You already have a lister application (${existing.status})`);
  }

  const body = pickApplyBody(req.body);
  if (!body.shopName || !body.phone || !body.email) {
    throw ApiError.badRequest('Display name, phone and email are required');
  }

  const hasDocs = body.documents?.length > 0;
  const vendor = await Vendor.create({
    ...body,
    user: req.user._id,
    status: 'pending',
    kycStatus: hasDocs ? 'pending' : 'not_submitted',
  });
  req.user.vendorProfile = vendor._id;
  req.user.role = 'customer';
  req.user.accountType = 'seeker';
  await req.user.save();
  res.status(201).json({
    vendor,
    message: hasDocs
      ? 'Lister application submitted. Admin will review your account and KYC documents for a verified checkmark.'
      : 'Lister application submitted. You can list properties once approved — upload KYC docs anytime for a verified checkmark.',
  });
}

function pickApplyBody(body) {
  const businessType = body.businessType === 'agency' ? 'agency' : 'home_owner';
  return {
    shopName: body.shopName?.trim(),
    tagline: body.tagline?.trim() || '',
    about: body.about || '',
    logo: body.logo,
    coverImage: body.coverImage,
    phone: body.phone?.trim(),
    email: body.email?.trim()?.toLowerCase(),
    whatsapp: body.whatsapp?.trim(),
    region: body.region,
    city: body.city,
    address: body.address,
    businessType,
    businessName: body.businessName,
    registrationNumber: body.registrationNumber,
    documents: Array.isArray(body.documents)
      ? body.documents
          .filter((d) => d?.url && d?.type)
          .map((d) => ({ type: d.type, label: d.label || d.type, url: d.url }))
      : [],
    bank: body.bank || {},
  };
}

export async function myVendor(req, res) {
  const vendor = await Vendor.findOne({ user: req.user._id });
  if (!vendor) throw ApiError.notFound('No vendor application found');
  res.json({ vendor });
}

export async function updateMyVendor(req, res) {
  const vendor = await Vendor.findOne({ user: req.user._id });
  if (!vendor) throw ApiError.notFound('No vendor profile found');
  if (vendor.status === 'suspended') throw ApiError.forbidden('Account suspended');

  const allowed = [
    'shopName', 'tagline', 'about', 'logo', 'coverImage', 'phone', 'email', 'whatsapp',
    'region', 'city', 'address', 'businessName', 'bank',
  ];
  for (const key of allowed) if (req.body[key] !== undefined) vendor[key] = req.body[key];

  if (Array.isArray(req.body.documents) && req.body.documents.length) {
    const extra = req.body.documents.filter((d) => d?.url && d?.type);
    vendor.documents.push(...extra.map((d) => ({ type: d.type, label: d.label || d.type, url: d.url })));
    if (extra.length && vendor.kycStatus !== 'verified') {
      vendor.kycStatus = 'pending';
      vendor.kycRejectionReason = undefined;
    }
  }
  await vendor.save();
  res.json({ vendor });
}

export async function publicVendorProfile(req, res) {
  const { idOrSlug } = req.params;
  const query = /^[a-f\d]{24}$/i.test(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug };
  const vendor = await Vendor.findOne({ ...query, status: 'approved', isActive: true }).select(PUBLIC_VENDOR);
  if (!vendor) throw ApiError.notFound('Vendor not found');

  const { page, limit, skip } = paginate(req.query);
  const Review = (await import('../models/Review.js')).default;
  const [products, total, closedDeals, reviews, reviewTotal] = await Promise.all([
    Product.find({ vendor: vendor._id, status: 'active' })
      .select('-costPrice')
      .populate('category', 'name slug')
      .sort({ isBoosted: -1, boostScore: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Product.countDocuments({ vendor: vendor._id, status: 'active' }),
    Order.countDocuments({
      vendors: vendor._id,
      status: { $in: ['delivered', 'receipt_confirmed'] },
    }),
    Review.find({ vendor: vendor._id, kind: 'vendor', isVisible: true })
      .populate('customer', 'name')
      .sort({ createdAt: -1 })
      .limit(20),
    Review.countDocuments({ vendor: vendor._id, kind: 'vendor', isVisible: true }),
  ]);

  res.json({
    vendor,
    products,
    total,
    page,
    pages: Math.ceil(total / limit),
    stats: {
      products: total,
      closedDeals,
      soldCount: vendor.soldCount || 0,
      rating: vendor.rating || 0,
      reviewCount: vendor.reviewCount || reviewTotal,
    },
    reviews,
  });
}

export async function listPublicVendors(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = { status: 'approved', isActive: true };
  if (req.query.q) {
    const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ shopName: rx }, { city: rx }, { about: rx }];
  }
  const [vendors, total] = await Promise.all([
    Vendor.find(filter).select(PUBLIC_VENDOR).sort({ badge: -1, soldCount: -1 }).skip(skip).limit(limit),
    Vendor.countDocuments(filter),
  ]);
  res.json({ vendors, total, page, pages: Math.ceil(total / limit) });
}

// ---------- Vendor dashboard ----------

export async function vendorDashboard(req, res) {
  const vendor = req.vendor;
  const days = Math.min(90, Math.max(7, parseInt(req.query.days, 10) || 30));
  const from = new Date(Date.now() - days * 86400000);

  const [pendingOrders, processingOrders, lowStock, recentOrders, products, revenueSeries, topProducts, completed] =
    await Promise.all([
      Order.countDocuments({ vendors: vendor._id, status: { $in: ['pending', 'confirmed'] } }),
      Order.countDocuments({ vendors: vendor._id, status: { $in: ['processing', 'ready_for_pickup', 'shipped'] } }),
      Product.countDocuments({
        vendor: vendor._id,
        status: 'active',
        $expr: { $lte: ['$stock', '$lowStockThreshold'] },
      }),
      Order.find({ vendors: vendor._id }).sort({ createdAt: -1 }).limit(8),
      Product.countDocuments({ vendor: vendor._id }),
      Order.aggregate([
        {
          $match: {
            vendors: vendor._id,
            createdAt: { $gte: from },
            status: { $nin: ['cancelled', 'awaiting_payment'] },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            orders: { $sum: 1 },
            revenue: { $sum: '$subtotal' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Order.aggregate([
        { $match: { vendors: vendor._id, createdAt: { $gte: from }, status: { $nin: ['cancelled', 'awaiting_payment'] } } },
        { $unwind: '$items' },
        { $match: { 'items.vendor': vendor._id } },
        {
          $group: {
            _id: '$items.product',
            name: { $first: '$items.name' },
            units: { $sum: '$items.quantity' },
            revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
          },
        },
        { $sort: { revenue: -1 } },
        { $limit: 5 },
      ]),
      Order.countDocuments({ vendors: vendor._id, status: { $in: ['delivered', 'receipt_confirmed'] } }),
    ]);

  res.json({
    vendor,
    summary: {
      pendingOrders,
      processingOrders,
      lowStock,
      products,
      completedOrders: completed,
      pendingBalance: vendor.wallet.pendingBalance,
      availableBalance: vendor.wallet.availableBalance,
      lifetimeEarnings: vendor.wallet.lifetimeEarnings,
    },
    analytics: {
      days,
      daily: revenueSeries,
      topProducts,
      gmv: revenueSeries.reduce((s, d) => s + (d.revenue || 0), 0),
      orders: revenueSeries.reduce((s, d) => s + (d.orders || 0), 0),
    },
    recentOrders: recentOrders.map((o) => sanitizeOrderForVendor(o, vendor._id)),
  });
}

export async function vendorOrders(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = { vendors: req.vendor._id };
  if (req.query.status) filter.status = req.query.status;
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);
  res.json({
    orders: orders.map((o) => sanitizeOrderForVendor(o, req.vendor._id)),
    total,
    page,
    pages: Math.ceil(total / limit),
  });
}

export async function vendorOrderDetail(req, res) {
  const order = await Order.findOne({ _id: req.params.id, vendors: req.vendor._id }).populate('customer', 'name');
  if (!order) throw ApiError.notFound('Order not found');
  res.json({ order: sanitizeOrderForVendor(order, req.vendor._id) });
}

export async function vendorUpdateOrder(req, res) {
  const settings = await getSettings();
  const order = await Order.findOne({ _id: req.params.id, vendors: req.vendor._id });
  if (!order) throw ApiError.notFound('Order not found');

  const { status, vendorNotes, hub } = req.body;
  const hubMode = order.fulfillmentMode === 'hub_delivery' || settings.marketplace.fulfillmentMode === 'hub_delivery';
  const allowed = hubMode
    ? ['confirmed', 'processing', 'ready_for_pickup']
    : ['confirmed', 'processing', 'shipped'];

  if (status) {
    if (!allowed.includes(status)) {
      throw ApiError.badRequest(`Vendors can only move orders to: ${allowed.join(', ')}`);
    }
    if (['delivered', 'receipt_confirmed', 'cancelled', 'at_hub', 'disputed'].includes(order.status)) {
      throw ApiError.badRequest('This order can no longer be updated by the vendor');
    }
    if (status === 'ready_for_pickup') {
      const hubs = settings.marketplace.hubs || [];
      const selected =
        hub ||
        (req.body.hubName && hubs.find((h) => h.name === req.body.hubName)) ||
        hubs[0];
      if (!selected?.name) throw ApiError.badRequest('Select a drop-off hub before marking ready for pickup');
      order.hub = {
        name: selected.name,
        region: selected.region,
        city: selected.city,
        address: selected.address,
        phone: selected.phone,
      };
      order.hubSelectedAt = new Date();
    }
    order.status = status;
    order.statusHistory.push({
      status,
      note:
        req.body.note ||
        (status === 'ready_for_pickup'
          ? `Vendor dropping at ${order.hub?.name || 'hub'}`
          : 'Updated by vendor'),
      by: req.user._id,
    });
  }
  if (vendorNotes !== undefined) order.vendorNotes = vendorNotes;
  await order.save();
  res.json({ order: sanitizeOrderForVendor(order, req.vendor._id) });
}

/** Strip customer contact when admin has disabled sharing (Jumia hub mode). */
function sanitizeOrderForVendor(order, vendorId) {
  const o = typeof order.toObject === 'function' ? order.toObject() : { ...order };
  o.items = (o.items || []).filter((i) => !i.vendor || String(i.vendor) === String(vendorId));
  o.items.forEach((i) => delete i.costPrice);

  if (!o.shareCustomerContact) {
    if (o.shippingAddress) {
      o.shippingAddress = {
        fullName: o.shippingAddress.fullName,
        region: o.shippingAddress.region,
        city: o.shippingAddress.city,
        phone: o.maskedPhone || '•••• (use in-app chat)',
        street: o.hub?.name ? `Drop at hub: ${o.hub.name}` : 'Deliver to nearest NovaHomes hub',
        landmark: o.hub?.address,
        email: undefined,
      };
    }
    if (o.customer && typeof o.customer === 'object') {
      o.customer = { name: o.customer.name };
    }
  }
  return o;
}

export async function vendorFinance(req, res) {
  const vendor = req.vendor;
  const { page, limit, skip } = paginate(req.query);
  const [payouts, total, heldOrders] = await Promise.all([
    Payout.find({ vendor: vendor._id }).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Payout.countDocuments({ vendor: vendor._id }),
    Order.find({
      vendors: vendor._id,
      'items.escrowStatus': 'held',
    })
      .select('orderNumber total status createdAt items deliveredAt receiptConfirmedAt')
      .sort({ createdAt: -1 })
      .limit(20),
  ]);

  res.json({
    wallet: vendor.wallet,
    payouts,
    total,
    page,
    pages: Math.ceil(total / limit),
    pendingOrders: heldOrders.map((o) => ({
      _id: o._id,
      orderNumber: o.orderNumber,
      status: o.status,
      createdAt: o.createdAt,
      deliveredAt: o.deliveredAt,
      amount: o.items
        .filter((i) => String(i.vendor) === String(vendor._id) && i.escrowStatus === 'held')
        .reduce((s, i) => s + (i.vendorEarns || 0), 0),
    })),
  });
}

export async function requestPayout(req, res) {
  const settings = await getSettings();
  const vendor = req.vendor;
  const amount = Number(req.body.amount);
  const min = settings.marketplace.minPayoutAmount || 50;
  if (!Number.isFinite(amount) || amount < min) {
    throw ApiError.badRequest(`Minimum payout is GH₵${min}`);
  }
  const updated = await Vendor.findOneAndUpdate(
    { _id: vendor._id, 'wallet.availableBalance': { $gte: amount } },
    { $inc: { 'wallet.availableBalance': -amount } },
    { new: true }
  );
  if (!updated) throw ApiError.badRequest('Insufficient available balance');

  const payout = await Payout.create({
    vendor: vendor._id,
    amount,
    method: req.body.method || vendor.bank?.preferredPayout || 'momo',
    destination: {
      accountName: vendor.bank?.accountName,
      bankName: vendor.bank?.bankName,
      accountNumber: vendor.bank?.accountNumber,
      momoNetwork: vendor.bank?.momoNetwork,
      momoNumber: vendor.bank?.momoNumber,
    },
    note: req.body.note,
  });
  res.status(201).json({ payout, wallet: updated.wallet });
}

// ---------- Buyer: confirm receipt → release escrow ----------

export async function confirmReceipt(req, res) {
  const order = await Order.findOne({ _id: req.params.id, customer: req.user._id });
  if (!order) throw ApiError.notFound('Order not found');
  if (!['delivered', 'shipped'].includes(order.status)) {
    throw ApiError.badRequest('You can confirm receipt after the order is delivered');
  }
  if (order.status === 'receipt_confirmed') {
    return res.json({ order, message: 'Receipt already confirmed' });
  }

  order.status = 'receipt_confirmed';
  order.receiptConfirmedAt = new Date();
  order.receiptConfirmedBy = req.user._id;
  order.statusHistory.push({ status: 'receipt_confirmed', note: 'Buyer confirmed goods received', by: req.user._id });
  await releaseEscrowForOrder(order);
  await order.save();
  res.json({ order, message: 'Thanks! Vendor funds will be released.' });
}

// ---------- Admin ----------

export async function adminListVendors(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.badge) filter.badge = req.query.badge;
  if (req.query.q) {
    const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ shopName: rx }, { email: rx }, { phone: rx }, { city: rx }];
  }
  const { mustFilterAssigned } = await import('../constants/permissions.js');
  const assigned = req.query.assigned;
  if (mustFilterAssigned(req.user, 'vendors.view_all') || assigned === 'me') {
    filter.assignedTo = req.user._id;
  } else if (assigned === 'unassigned') {
    filter.$and = [...(filter.$and || []), { $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }] }];
  } else if (assigned && assigned !== 'all') {
    filter.assignedTo = assigned;
  }
  const [vendors, total] = await Promise.all([
    Vendor.find(filter)
      .populate('user', 'name email phone')
      .populate('assignedTo', 'name email staffRole')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Vendor.countDocuments(filter),
  ]);
  res.json({ vendors, total, page, pages: Math.ceil(total / limit), statuses: VENDOR_STATUSES, badges: BADGE_TIERS });
}

export async function adminGetVendor(req, res) {
  const vendor = await Vendor.findById(req.params.id)
    .populate('user', 'name email phone createdAt')
    .populate('assignedTo', 'name email staffRole');
  if (!vendor) throw ApiError.notFound('Vendor not found');
  const { mustFilterAssigned } = await import('../constants/permissions.js');
  if (
    mustFilterAssigned(req.user, 'vendors.view_all') &&
    String(vendor.assignedTo?._id || vendor.assignedTo || '') !== String(req.user._id)
  ) {
    throw ApiError.forbidden('This vendor case is not assigned to you');
  }
  const productCount = await Product.countDocuments({ vendor: vendor._id });
  res.json({ vendor, productCount });
}

export async function adminReviewVendor(req, res) {
  const settings = await getSettings();
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw ApiError.notFound('Vendor not found');
  const { mustFilterAssigned } = await import('../constants/permissions.js');
  if (mustFilterAssigned(req.user, 'vendors.view_all') && String(vendor.assignedTo || '') !== String(req.user._id)) {
    throw ApiError.forbidden('This vendor case is not assigned to you');
  }

  const { status, rejectionReason, badge, badgeNote, kycDecision, kycRejectionReason } = req.body;
  if (status) {
    if (!VENDOR_STATUSES.includes(status)) throw ApiError.badRequest('Invalid status');
    vendor.status = status;
    if (status === 'approved') {
      vendor.approvedAt = new Date();
      vendor.approvedBy = req.user._id;
      vendor.rejectionReason = undefined;
      // Verified checkmark only when KYC docs exist and are approved — never auto-grant without docs
      if (
        settings.marketplace.autoVerifiedBadgeOnApproval &&
        vendor.badge === 'none' &&
        vendor.documents?.length > 0 &&
        vendor.kycStatus === 'verified'
      ) {
        vendor.badge = 'verified';
        vendor.badgeUpdatedAt = new Date();
        vendor.badgeNote = 'KYC verified';
      }
      await User.findByIdAndUpdate(vendor.user, {
        role: 'vendor',
        accountType: 'lister',
        vendorProfile: vendor._id,
      });
    }
    if (status === 'rejected') {
      vendor.rejectionReason = rejectionReason || 'Application rejected';
    }
    if (status === 'suspended') {
      await Product.updateMany({ vendor: vendor._id, status: 'active' }, { status: 'archived' });
    }
  }

  // Separate KYC review → verified checkmark
  if (kycDecision === 'approve') {
    if (!vendor.documents?.length) throw ApiError.badRequest('Vendor has no KYC documents to verify');
    vendor.kycStatus = 'verified';
    vendor.kycReviewedAt = new Date();
    vendor.kycReviewedBy = req.user._id;
    vendor.kycRejectionReason = undefined;
    if (vendor.badge === 'none' || vendor.badge === 'verified') {
      vendor.badge = 'verified';
      vendor.badgeUpdatedAt = new Date();
      vendor.badgeNote = badgeNote || 'KYC documents verified';
    }
  } else if (kycDecision === 'reject') {
    vendor.kycStatus = 'rejected';
    vendor.kycReviewedAt = new Date();
    vendor.kycReviewedBy = req.user._id;
    vendor.kycRejectionReason = kycRejectionReason || rejectionReason || 'KYC documents rejected';
    if (vendor.badge === 'verified') {
      vendor.badge = 'none';
      vendor.badgeUpdatedAt = new Date();
      vendor.badgeNote = 'KYC rejected';
    }
  }

  if (badge) {
    if (!BADGE_TIERS.includes(badge)) throw ApiError.badRequest('Invalid badge tier');
    vendor.badge = badge;
    vendor.badgeUpdatedAt = new Date();
    vendor.badgeNote = badgeNote || vendor.badgeNote;
  }

  await vendor.save();
  res.json({ vendor });
}

export async function adminRemindVendor(req, res) {
  const order = await Order.findById(req.params.orderId);
  if (!order) throw ApiError.notFound('Order not found');
  if (!order.primaryVendor && !order.vendors?.length) throw ApiError.badRequest('Order has no vendor');

  const vendorId = req.body.vendorId || order.primaryVendor || order.vendors[0];
  const vendor = await Vendor.findById(vendorId);
  if (!vendor) throw ApiError.notFound('Vendor not found');

  const message =
    req.body.message ||
    `Reminder: Order ${order.orderNumber} is still at "${order.status}". Please process it promptly.`;

  const reminder = await VendorReminder.create({
    order: order._id,
    vendor: vendor._id,
    sentBy: req.user._id,
    message,
    channel: req.body.channel || 'in_app',
  });

  order.lastVendorReminderAt = new Date();
  order.reminderCount = (order.reminderCount || 0) + 1;
  order.statusHistory.push({ status: order.status, note: `Admin reminder sent: ${message}`, by: req.user._id });
  await order.save();

  vendor.lastReminderAt = new Date();
  vendor.stats.remindersSent = (vendor.stats.remindersSent || 0) + 1;
  await vendor.save();

  res.status(201).json({ reminder, order });
}

export async function adminListPayouts(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const [payouts, total] = await Promise.all([
    Payout.find(filter).populate('vendor', 'shopName email phone badge').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Payout.countDocuments(filter),
  ]);
  res.json({ payouts, total, page, pages: Math.ceil(total / limit) });
}

export async function adminProcessPayout(req, res) {
  const payout = await Payout.findById(req.params.id).populate('vendor');
  if (!payout) throw ApiError.notFound('Payout not found');
  const { status, adminNote, proofUrl, payViaPaystack, bankCode } = req.body;
  if (!['processing', 'paid', 'rejected', 'cancelled'].includes(status)) {
    throw ApiError.badRequest('Invalid payout status');
  }

  if (status === 'rejected' || status === 'cancelled') {
    if (['requested', 'processing'].includes(payout.status)) {
      await Vendor.findByIdAndUpdate(payout.vendor._id || payout.vendor, {
        $inc: { 'wallet.availableBalance': payout.amount },
      });
    }
  }

  // Optional live MoMo/bank transfer via Paystack when marking paid
  if (status === 'paid' && payViaPaystack && payout.status !== 'paid') {
    const { paystack } = await import('../services/payments/paystack.js');
    const dest = payout.destination || {};
    const accountNumber = dest.momoNumber || dest.accountNumber;
    const name = dest.accountName || payout.vendor?.shopName || 'Vendor';
    const code =
      bankCode ||
      (dest.momoNetwork === 'MTN'
        ? 'MTN'
        : dest.momoNetwork === 'Telecel'
          ? 'VOD'
          : dest.momoNetwork === 'AT'
            ? 'ATL'
            : dest.bankName);
    if (!accountNumber || !code) {
      throw ApiError.badRequest('Payout destination incomplete for Paystack transfer (need MoMo/bank number + bank code)');
    }
    const recipient = await paystack.createTransferRecipient({
      name,
      accountNumber: String(accountNumber),
      bankCode: String(code),
      type: payout.method === 'bank' ? 'nuban' : 'mobile_money',
    });
    const reference = `PAYOUT-${payout._id.toString().slice(-8)}-${Date.now().toString(36)}`.toUpperCase();
    const transfer = await paystack.initiateTransfer({
      amount: payout.amount,
      recipientCode: recipient.recipient_code,
      reason: `Vendor payout ${payout.vendor?.shopName || ''}`,
      reference,
    });
    payout.transfer = {
      recipientCode: recipient.recipient_code,
      transferCode: transfer.transfer_code,
      reference,
      status: transfer.status,
      raw: { recipient, transfer },
    };
  }

  if (status === 'paid' && payout.status !== 'paid') {
    await Vendor.findByIdAndUpdate(payout.vendor._id || payout.vendor, {
      $inc: { 'wallet.lifetimeWithdrawn': payout.amount },
    });
  }

  payout.status = status;
  payout.adminNote = adminNote;
  if (proofUrl) payout.proofUrl = proofUrl;
  payout.processedBy = req.user._id;
  payout.processedAt = new Date();
  await payout.save();
  res.json({ payout });
}

export async function vendorReminders(req, res) {
  const reminders = await VendorReminder.find({ vendor: req.vendor._id })
    .populate('order', 'orderNumber status')
    .sort({ createdAt: -1 })
    .limit(50);
  res.json({ reminders });
}
