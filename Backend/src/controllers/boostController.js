import crypto from 'node:crypto';
import Boost from '../models/Boost.js';
import Product from '../models/Product.js';
import { ApiError, paginate } from '../utils/ApiError.js';
import { getSettings } from '../services/settings.js';
import { env } from '../config/env.js';
import { getActiveChannel } from '../services/payments/index.js';

async function activateBoost(boost) {
  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + boost.days * 86400000);
  boost.status = 'active';
  boost.startsAt = startsAt;
  boost.endsAt = endsAt;
  await boost.save();

  await Product.findByIdAndUpdate(boost.product, {
    isBoosted: true,
    boostEndsAt: endsAt,
    $inc: { boostScore: boost.days * 10 + boost.amount },
  });
  return boost;
}

export async function expireBoosts() {
  const now = new Date();
  const expired = await Boost.find({ status: 'active', endsAt: { $lt: now } });
  for (const boost of expired) {
    boost.status = 'expired';
    await boost.save();
    const stillActive = await Boost.exists({
      product: boost.product,
      status: 'active',
      endsAt: { $gt: now },
    });
    if (!stillActive) {
      await Product.findByIdAndUpdate(boost.product, { isBoosted: false, boostScore: 0 });
    }
  }
  return expired.length;
}

export async function quoteBoost(req, res) {
  const settings = await getSettings();
  if (!settings.marketplace.boostEnabled) throw ApiError.badRequest('Product boosting is currently disabled');
  const days = Math.max(
    settings.marketplace.boostMinDays,
    Math.min(settings.marketplace.boostMaxDays, parseInt(req.query.days || req.body?.days, 10) || 1)
  );
  const dailyRate = settings.marketplace.boostDailyRate;
  res.json({
    days,
    dailyRate,
    amount: days * dailyRate,
    minDays: settings.marketplace.boostMinDays,
    maxDays: settings.marketplace.boostMaxDays,
  });
}

export async function createOnlineBoost(req, res) {
  const settings = await getSettings();
  if (!settings.marketplace.boostEnabled) throw ApiError.badRequest('Product boosting is currently disabled');

  const product = await Product.findOne({ _id: req.body.productId, vendor: req.vendor._id });
  if (!product) throw ApiError.notFound('Product not found');
  if (product.status !== 'active') throw ApiError.badRequest('Only live products can be boosted');

  const days = Math.max(
    settings.marketplace.boostMinDays,
    Math.min(settings.marketplace.boostMaxDays, parseInt(req.body.days, 10) || 1)
  );
  const dailyRate = settings.marketplace.boostDailyRate;
  const amount = days * dailyRate;

  const boost = await Boost.create({
    product: product._id,
    vendor: req.vendor._id,
    requestedBy: req.user._id,
    days,
    dailyRate,
    amount,
    channel: 'online',
    status: 'pending_payment',
  });

  try {
    const provider = await getActiveChannel();
    const reference = `BOOST-${boost._id.toString().slice(-6)}-${crypto.randomBytes(3).toString('hex')}`.toUpperCase();
    const { authorizationUrl } = await provider.initialize({
      order: { total: amount, orderNumber: reference, paymentMethod: req.body.paymentMethod || 'mobile_money', _id: boost._id, channel: 'web' },
      email: req.user.email,
      reference,
      callbackUrl: `${env.webUrl}/vendor/boosts/callback`,
    });
    boost.payment = { reference, authorizationUrl };
    await boost.save();
    res.status(201).json({ boost, payment: { reference, authorizationUrl } });
  } catch (err) {
    boost.status = 'cancelled';
    await boost.save();
    throw err;
  }
}

export async function verifyBoostPayment(req, res) {
  const boost = await Boost.findOne({ 'payment.reference': req.params.reference, vendor: req.vendor._id });
  if (!boost) throw ApiError.notFound('Boost payment not found');
  if (boost.status === 'active') return res.json({ boost });

  const { paystack } = await import('../services/payments/paystack.js');
  const result = await paystack.verify(req.params.reference);
  if (!result.paid) throw ApiError.badRequest('Payment not completed yet');
  if (result.amount + 0.01 < boost.amount) throw ApiError.badRequest('Underpayment');

  boost.payment.paidAt = new Date();
  boost.payment.amountPaid = result.amount;
  boost.payment.gatewayChannel = result.gatewayChannel;
  await activateBoost(boost);
  res.json({ boost });
}

export async function createManualBoost(req, res) {
  const settings = await getSettings();
  if (!settings.marketplace.boostEnabled) throw ApiError.badRequest('Product boosting is currently disabled');

  const product = await Product.findOne({ _id: req.body.productId, vendor: req.vendor._id });
  if (!product) throw ApiError.notFound('Product not found');

  const days = Math.max(
    settings.marketplace.boostMinDays,
    Math.min(settings.marketplace.boostMaxDays, parseInt(req.body.days, 10) || 1)
  );
  const dailyRate = settings.marketplace.boostDailyRate;
  const amount = days * dailyRate;

  if (!req.body.proofUrl && !req.body.payerPhone) {
    throw ApiError.badRequest('Provide payment proof or payer phone for offline boost requests');
  }

  const boost = await Boost.create({
    product: product._id,
    vendor: req.vendor._id,
    requestedBy: req.user._id,
    days,
    dailyRate,
    amount,
    channel: 'manual',
    status: 'pending_review',
    manual: {
      payerName: req.body.payerName || req.user.name,
      payerPhone: req.body.payerPhone,
      method: req.body.method || 'cash',
      note: req.body.note,
      proofUrl: req.body.proofUrl,
    },
  });

  res.status(201).json({ boost, message: 'Submitted for admin review. You will see the result once payment is confirmed.' });
}

export async function myBoosts(req, res) {
  await expireBoosts();
  const { page, limit, skip } = paginate(req.query);
  const filter = { vendor: req.vendor._id };
  if (req.query.status) filter.status = req.query.status;
  const [boosts, total] = await Promise.all([
    Boost.find(filter).populate('product', 'name images slug status').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Boost.countDocuments(filter),
  ]);
  res.json({ boosts, total, page, pages: Math.ceil(total / limit) });
}

export async function adminListBoosts(req, res) {
  await expireBoosts();
  const { page, limit, skip } = paginate(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.channel) filter.channel = req.query.channel;
  const [boosts, total] = await Promise.all([
    Boost.find(filter)
      .populate('product', 'name images slug')
      .populate('vendor', 'shopName email phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Boost.countDocuments(filter),
  ]);
  res.json({ boosts, total, page, pages: Math.ceil(total / limit) });
}

export async function adminReviewBoost(req, res) {
  const boost = await Boost.findById(req.params.id);
  if (!boost) throw ApiError.notFound('Boost request not found');
  if (!['pending_review', 'pending_payment'].includes(boost.status)) {
    throw ApiError.badRequest('This boost is not awaiting review');
  }

  const { decision, reviewNote, adminProofUrl } = req.body;
  if (decision === 'approve') {
    if (adminProofUrl) boost.manual.adminProofUrl = adminProofUrl;
    boost.manual.reviewedBy = req.user._id;
    boost.manual.reviewedAt = new Date();
    boost.manual.reviewNote = reviewNote;
    await activateBoost(boost);
    return res.json({ boost, message: 'Boost activated' });
  }
  if (decision === 'reject') {
    boost.status = 'rejected';
    boost.rejectionReason = reviewNote || 'Payment could not be verified';
    boost.manual.reviewedBy = req.user._id;
    boost.manual.reviewedAt = new Date();
    boost.manual.reviewNote = reviewNote;
    await boost.save();
    return res.json({ boost, message: 'Boost rejected' });
  }
  throw ApiError.badRequest('decision must be approve or reject');
}
