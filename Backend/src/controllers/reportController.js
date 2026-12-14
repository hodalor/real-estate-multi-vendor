import Report, { REPORT_REASONS } from '../models/Report.js';
import Product from '../models/Product.js';
import { ApiError, paginate } from '../utils/ApiError.js';
import { notify } from '../services/notify.js';

export async function createReport(req, res) {
  const productId = req.body.product || req.body.productId;
  if (!productId) throw ApiError.badRequest('product is required');
  if (!REPORT_REASONS.includes(req.body.reason)) throw ApiError.badRequest('Invalid reason');

  const product = await Product.findById(productId).populate('vendor', 'shopName email');
  if (!product) throw ApiError.notFound('Listing not found');

  try {
    const report = await Report.create({
      product: product._id,
      reporter: req.user._id,
      reason: req.body.reason,
      details: String(req.body.details || '').trim().slice(0, 2000),
    });
    notify.listingReported(report, product, req.user).catch(() => {});
    res.status(201).json({ report, message: 'Thanks. Our team will review this listing.' });
  } catch (e) {
    if (e.code === 11000) throw ApiError.badRequest('You already reported this listing');
    throw e;
  }
}

export async function adminListReports(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const [reports, total] = await Promise.all([
    Report.find(filter)
      .populate('product', 'name slug status images')
      .populate('reporter', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Report.countDocuments(filter),
  ]);
  res.json({ reports, total, page, pages: Math.ceil(total / limit), reasons: REPORT_REASONS });
}

export async function adminReviewReport(req, res) {
  const report = await Report.findById(req.params.id);
  if (!report) throw ApiError.notFound('Report not found');
  const { status, adminNote, takeDown } = req.body;
  if (status && !['open', 'reviewed', 'dismissed', 'actioned'].includes(status)) {
    throw ApiError.badRequest('Invalid status');
  }
  if (status) report.status = status;
  if (adminNote !== undefined) report.adminNote = String(adminNote).slice(0, 2000);
  report.reviewedAt = new Date();
  report.reviewedBy = req.user._id;

  if (takeDown) {
    await Product.findByIdAndUpdate(report.product, {
      status: 'archived',
      rejectionReason: 'Taken down after a report',
    });
    report.status = 'actioned';
  }
  await report.save();
  res.json({ report, message: takeDown ? 'Listing taken down' : 'Report updated' });
}
