import Inquiry, { INQUIRY_STATUSES } from '../models/Inquiry.js';
import Product from '../models/Product.js';
import { ApiError, paginate } from '../utils/ApiError.js';
import { notify } from '../services/notify.js';

const OWNER_DECISIONS = ['accepted', 'declined', 'proposed'];
const PUBLIC_STATUSES = ['pending', 'proposed', 'accepted', 'declined', 'completed', 'cancelled'];

function normalizeStatus(status) {
  if (!status) return status;
  if (status === 'new' || status === 'contacted') return 'pending';
  if (status === 'viewing_scheduled') return 'accepted';
  if (status === 'closed') return 'completed';
  return status;
}

/** Customer: book a viewing appointment. */
export async function createInquiry(req, res) {
  const productId = req.body.product || req.body.productId;
  if (!productId) throw ApiError.badRequest('product is required');

  const viewingRaw = req.body.preferredViewingAt || req.body.viewingAt;
  if (!viewingRaw) throw ApiError.badRequest('Choose a date and time for the viewing');
  const preferredViewingAt = new Date(viewingRaw);
  if (Number.isNaN(preferredViewingAt.getTime())) throw ApiError.badRequest('Invalid viewing date/time');
  if (preferredViewingAt.getTime() < Date.now() - 60_000) {
    throw ApiError.badRequest('Viewing time must be in the future');
  }

  const product = await Product.findOne({ _id: productId, status: 'active' });
  if (!product) throw ApiError.notFound('Listing not found');
  if (!product.vendor) throw ApiError.badRequest('This listing has no lister');

  const inquiry = await Inquiry.create({
    customer: req.user._id,
    vendor: product.vendor,
    product: product._id,
    message: String(req.body.message || '').trim().slice(0, 2000),
    phone: req.body.phone?.trim() || req.user.phone,
    email: req.body.email?.trim()?.toLowerCase() || req.user.email,
    preferredViewingAt,
    offerAmount: req.body.offerAmount != null && req.body.offerAmount !== ''
      ? Number(req.body.offerAmount)
      : undefined,
    status: 'pending',
  });

  await Product.findByIdAndUpdate(product._id, { $inc: { inquiryCount: 1 } });

  await inquiry.populate([
    { path: 'product', select: 'name slug images price listingType location' },
    { path: 'vendor', select: 'shopName slug phone email badge whatsapp' },
  ]);

  notify.viewingRequested({
    buyer: req.user,
    vendor: inquiry.vendor,
    product: inquiry.product,
    inquiry,
  }).catch((e) => console.error('viewingRequested notify', e.message));

  res.status(201).json({
    inquiry,
    message: 'Viewing request sent. The owner will confirm if they are available.',
  });
}

/** Customer: my viewing requests. */
export async function myInquiries(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = { customer: req.user._id };
  if (req.query.status) filter.status = normalizeStatus(req.query.status);

  const [inquiries, total] = await Promise.all([
    Inquiry.find(filter)
      .populate('product', 'name slug images price listingType availability location')
      .populate('vendor', 'shopName slug phone email badge logo')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Inquiry.countDocuments(filter),
  ]);

  res.json({ inquiries, total, page, pages: Math.ceil(total / limit), statuses: PUBLIC_STATUSES });
}

/** Vendor portal: viewing requests for my listings. */
export async function vendorListInquiries(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = { vendor: req.vendor._id };
  if (req.query.status) filter.status = normalizeStatus(req.query.status);
  if (req.query.product) filter.product = req.query.product;

  const [inquiries, total] = await Promise.all([
    Inquiry.find(filter)
      .populate('product', 'name slug images price listingType availability')
      .populate('customer', 'name email phone')
      .sort({ preferredViewingAt: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Inquiry.countDocuments(filter),
  ]);

  res.json({ inquiries, total, page, pages: Math.ceil(total / limit), statuses: PUBLIC_STATUSES });
}

/**
 * Vendor: accept or decline a viewing (availability on that day/time).
 * Body: { decision: 'accepted'|'declined', vendorNote?, proposedViewingAt? }
 * Also accepts legacy { status }.
 */
export async function vendorUpdateInquiry(req, res) {
  const inquiry = await Inquiry.findOne({ _id: req.params.id, vendor: req.vendor._id });
  if (!inquiry) throw ApiError.notFound('Viewing request not found');

  const decision = normalizeStatus(req.body.decision || req.body.status);
  const { vendorNote, proposedViewingAt, preferredViewingAt } = req.body;

  if (decision !== undefined) {
    if (!INQUIRY_STATUSES.includes(decision)) throw ApiError.badRequest('Invalid status');
    inquiry.status = decision;
    if (OWNER_DECISIONS.includes(decision) || decision === 'completed' || decision === 'cancelled') {
      inquiry.decidedAt = new Date();
    }
    if (decision === 'completed' || decision === 'cancelled' || decision === 'declined') {
      inquiry.closedAt = new Date();
    } else {
      inquiry.closedAt = undefined;
    }
  }
  if (vendorNote !== undefined) inquiry.vendorNote = String(vendorNote).slice(0, 2000);
  if (proposedViewingAt !== undefined) {
    inquiry.proposedViewingAt = proposedViewingAt ? new Date(proposedViewingAt) : undefined;
    if (inquiry.proposedViewingAt && (!decision || decision === 'declined')) {
      inquiry.status = 'proposed';
      inquiry.closedAt = undefined;
    }
  }
  if (preferredViewingAt !== undefined) {
    inquiry.preferredViewingAt = preferredViewingAt ? new Date(preferredViewingAt) : inquiry.preferredViewingAt;
  }

  await inquiry.save();
  await inquiry.populate([
    { path: 'product', select: 'name slug images price listingType' },
    { path: 'customer', select: 'name email phone' },
    { path: 'vendor', select: 'shopName slug phone email' },
  ]);

  if (OWNER_DECISIONS.includes(inquiry.status)) {
    notify.viewingDecided({
      buyer: inquiry.customer,
      vendor: inquiry.vendor,
      product: inquiry.product,
      inquiry,
    }).catch((e) => console.error('viewingDecided notify', e.message));
  }

  const msg =
    inquiry.status === 'accepted'
      ? 'Viewing accepted — you are available at that time'
      : inquiry.status === 'proposed'
        ? 'New time proposed to the buyer'
        : inquiry.status === 'declined'
          ? 'Viewing declined'
          : 'Updated';

  res.json({ inquiry, message: msg });
}

/** Buyer: accept a counter-proposed time or cancel. */
export async function customerRespondInquiry(req, res) {
  const inquiry = await Inquiry.findOne({ _id: req.params.id, customer: req.user._id });
  if (!inquiry) throw ApiError.notFound('Viewing request not found');

  const decision = req.body.decision;
  if (decision === 'accept_proposal') {
    if (!inquiry.proposedViewingAt) throw ApiError.badRequest('The lister has not proposed another time');
    inquiry.preferredViewingAt = inquiry.proposedViewingAt;
    inquiry.status = 'accepted';
    inquiry.decidedAt = new Date();
    inquiry.closedAt = undefined;
  } else if (decision === 'cancel') {
    inquiry.status = 'cancelled';
    inquiry.closedAt = new Date();
  } else {
    throw ApiError.badRequest('decision must be accept_proposal or cancel');
  }

  await inquiry.save();
  await inquiry.populate([
    { path: 'product', select: 'name slug images price listingType' },
    { path: 'vendor', select: 'shopName slug phone email' },
    { path: 'customer', select: 'name email phone' },
  ]);

  notify.viewingDecided({
    buyer: inquiry.customer,
    vendor: inquiry.vendor,
    product: inquiry.product,
    inquiry,
  }).catch((e) => console.error('viewingDecided notify', e.message));

  res.json({
    inquiry,
    message: decision === 'accept_proposal' ? 'Proposed time accepted' : 'Viewing cancelled',
  });
}

/** Admin: all viewing appointments. */
export async function adminListInquiries(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = {};
  if (req.query.status) filter.status = normalizeStatus(req.query.status);
  if (req.query.vendor) filter.vendor = req.query.vendor;
  if (req.query.product) filter.product = req.query.product;

  const [inquiries, total] = await Promise.all([
    Inquiry.find(filter)
      .populate('product', 'name slug images price listingType')
      .populate('vendor', 'shopName email phone badge')
      .populate('customer', 'name email phone')
      .sort({ preferredViewingAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Inquiry.countDocuments(filter),
  ]);

  res.json({ inquiries, total, page, pages: Math.ceil(total / limit), statuses: PUBLIC_STATUSES });
}
