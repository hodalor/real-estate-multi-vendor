import Review from '../models/Review.js';
import Product from '../models/Product.js';
import Vendor from '../models/Vendor.js';
import Order from '../models/Order.js';
import { ApiError, paginate } from '../utils/ApiError.js';

async function recalcProduct(productId) {
  if (!productId) return;
  const [agg] = await Review.aggregate([
    { $match: { product: productId, kind: 'product', isVisible: true } },
    { $group: { _id: null, rating: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Product.findByIdAndUpdate(productId, {
    rating: agg ? Math.round(agg.rating * 10) / 10 : 0,
    reviewCount: agg?.count || 0,
  });
}

async function recalcVendor(vendorId) {
  if (!vendorId) return;
  const [agg] = await Review.aggregate([
    { $match: { vendor: vendorId, isVisible: true } },
    { $group: { _id: null, rating: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Vendor.findByIdAndUpdate(vendorId, {
    rating: agg ? Math.round(agg.rating * 10) / 10 : 0,
    reviewCount: agg?.count || 0,
  });
}

export async function listProductReviews(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = { product: req.params.productId, kind: 'product', isVisible: true };
  const [reviews, total] = await Promise.all([
    Review.find(filter).populate('customer', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Review.countDocuments(filter),
  ]);
  res.json({ reviews, total, page, pages: Math.ceil(total / limit) });
}

export async function createReview(req, res) {
  const product = await Product.findById(req.params.productId);
  if (!product || product.status !== 'active') throw ApiError.notFound('Product not found');

  const rating = Number(req.body.rating);
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) throw ApiError.badRequest('Rating must be 1–5');

  const purchased = await Order.exists({
    customer: req.user._id,
    status: { $in: ['delivered', 'receipt_confirmed'] },
    'items.product': product._id,
  });

  try {
    const review = await Review.create({
      kind: 'product',
      product: product._id,
      vendor: product.vendor,
      order: req.body.orderId,
      customer: req.user._id,
      rating,
      title: req.body.title,
      comment: req.body.comment,
    });
    await recalcProduct(product._id);
    await recalcVendor(product.vendor);
    res.status(201).json({ review, verifiedPurchase: Boolean(purchased) });
  } catch (err) {
    if (err.code === 11000) throw ApiError.badRequest('You already reviewed this product');
    throw err;
  }
}

export async function listVendorReviews(req, res) {
  const vendor = await Vendor.findById(req.params.vendorId).select('_id');
  if (!vendor) throw ApiError.notFound('Vendor not found');
  const { page, limit, skip } = paginate(req.query);
  const since = req.query.since ? new Date(req.query.since) : null;
  const filter = { vendor: vendor._id, kind: 'vendor', isVisible: true };
  if (since && !Number.isNaN(since.getTime())) filter.createdAt = { $gt: since };

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .populate('customer', 'name')
      .sort({ createdAt: -1 })
      .skip(since ? 0 : skip)
      .limit(since ? 50 : limit),
    Review.countDocuments({ vendor: vendor._id, kind: 'vendor', isVisible: true }),
  ]);
  res.json({
    reviews,
    total,
    page: since ? 1 : page,
    pages: since ? 1 : Math.ceil(total / limit),
    serverTime: new Date().toISOString(),
  });
}

export async function createVendorReview(req, res) {
  const vendor = await Vendor.findOne({ _id: req.params.vendorId, status: 'approved', isActive: true });
  if (!vendor) throw ApiError.notFound('Vendor not found');

  const rating = Number(req.body.rating);
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) throw ApiError.badRequest('Rating must be 1–5');
  if (!String(req.body.comment || '').trim()) throw ApiError.badRequest('Please leave a comment');

  const boughtFrom = await Order.exists({
    customer: req.user._id,
    vendors: vendor._id,
    status: { $in: ['delivered', 'receipt_confirmed', 'shipped'] },
  });

  try {
    const review = await Review.create({
      kind: 'vendor',
      vendor: vendor._id,
      customer: req.user._id,
      rating,
      title: req.body.title,
      comment: String(req.body.comment).trim(),
    });
    await review.populate('customer', 'name');
    await recalcVendor(vendor._id);
    const updated = await Vendor.findById(vendor._id).select('rating reviewCount');
    res.status(201).json({
      review,
      verifiedPurchase: Boolean(boughtFrom),
      vendor: { rating: updated.rating, reviewCount: updated.reviewCount },
    });
  } catch (err) {
    if (err.code === 11000) throw ApiError.badRequest('You already reviewed this seller');
    throw err;
  }
}
