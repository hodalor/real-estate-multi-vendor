import ReturnRequest, { RETURN_STATUSES } from '../models/ReturnRequest.js';
import Order from '../models/Order.js';
import { ApiError, paginate } from '../utils/ApiError.js';
import { refundOrder } from '../services/refunds.js';

export async function openReturn(req, res) {
  const order = await Order.findOne({ _id: req.params.orderId, customer: req.user._id });
  if (!order) throw ApiError.notFound('Order not found');
  if (!['delivered', 'receipt_confirmed', 'shipped'].includes(order.status)) {
    throw ApiError.badRequest('Returns can be opened after delivery');
  }
  if (!req.body.reason?.trim()) throw ApiError.badRequest('Reason is required');

  const existing = await ReturnRequest.findOne({
    order: order._id,
    customer: req.user._id,
    status: { $in: ['requested', 'approved', 'received'] },
  });
  if (existing) throw ApiError.badRequest('A return is already open for this order');

  const items = (req.body.items || order.items || []).map((i) => ({
    product: i.product,
    name: i.name,
    quantity: i.quantity,
    price: i.price,
  }));

  const ret = await ReturnRequest.create({
    order: order._id,
    vendor: order.primaryVendor,
    customer: req.user._id,
    reason: req.body.reason.trim(),
    details: req.body.details,
    items,
    refundAmount: order.total,
  });

  order.statusHistory.push({
    status: order.status,
    note: `Return requested: ${ret.reason}`,
    by: req.user._id,
  });
  await order.save();

  res.status(201).json({ returnRequest: ret });
}

export async function myReturns(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = { customer: req.user._id };
  const [returns, total] = await Promise.all([
    ReturnRequest.find(filter).populate('order', 'orderNumber total status').sort({ createdAt: -1 }).skip(skip).limit(limit),
    ReturnRequest.countDocuments(filter),
  ]);
  res.json({ returns, total, page, pages: Math.ceil(total / limit) });
}

export async function adminListReturns(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const [returns, total] = await Promise.all([
    ReturnRequest.find(filter)
      .populate('order', 'orderNumber total paymentStatus payment')
      .populate('customer', 'name email phone')
      .populate('vendor', 'shopName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    ReturnRequest.countDocuments(filter),
  ]);
  res.json({ returns, total, page, pages: Math.ceil(total / limit), statuses: RETURN_STATUSES });
}

export async function adminResolveReturn(req, res) {
  const ret = await ReturnRequest.findById(req.params.id);
  if (!ret) throw ApiError.notFound('Return not found');
  const { status, adminNote, issueRefund } = req.body;
  if (!RETURN_STATUSES.includes(status)) throw ApiError.badRequest('Invalid status');

  ret.status = status;
  ret.adminNote = adminNote;
  ret.resolvedBy = req.user._id;
  ret.resolvedAt = new Date();

  let refund = null;
  if ((status === 'refunded' || issueRefund) && ret.order) {
    refund = await refundOrder(ret.order, {
      amountGhs: ret.refundAmount,
      reason: ret.reason,
      by: req.user._id,
    });
    ret.status = 'refunded';
    ret.refundReference = refund.order?.payment?.refund?.reference;
  }

  await ret.save();
  res.json({ returnRequest: ret, refund });
}
