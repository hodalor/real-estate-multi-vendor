import Dispute from '../models/Dispute.js';
import Order from '../models/Order.js';
import { ApiError, paginate } from '../utils/ApiError.js';

export async function openDispute(req, res) {
  const order = await Order.findById(req.params.orderId);
  if (!order) throw ApiError.notFound('Order not found');
  const isCustomer = String(order.customer) === String(req.user._id);
  const isVendor =
    req.user.role === 'vendor' &&
    req.user.vendorProfile &&
    order.vendors.some((v) => String(v) === String(req.user.vendorProfile));
  if (!isCustomer && !isVendor && req.user.role !== 'admin') throw ApiError.forbidden();

  if (!['delivered', 'shipped', 'at_hub', 'receipt_confirmed', 'disputed'].includes(order.status)) {
    throw ApiError.badRequest('Disputes can be opened after the order is in fulfilment/delivery');
  }
  if (order.disputeStatus === 'open' || order.disputeStatus === 'under_review') {
    throw ApiError.badRequest('A dispute is already open on this order');
  }
  if (!req.body.reason?.trim()) throw ApiError.badRequest('Reason is required');

  const dispute = await Dispute.create({
    order: order._id,
    vendor: order.primaryVendor,
    openedBy: req.user._id,
    reason: req.body.reason.trim(),
    details: req.body.details,
    evidenceUrls: req.body.evidenceUrls || [],
    status: 'open',
  });

  order.status = 'disputed';
  order.disputeStatus = 'open';
  order.disputeId = dispute._id;
  order.statusHistory.push({ status: 'disputed', note: `Dispute opened: ${dispute.reason}`, by: req.user._id });
  await order.save();

  res.status(201).json({ dispute, order });
}

export async function adminListDisputes(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const { mustFilterAssigned } = await import('../constants/permissions.js');
  const assigned = req.query.assigned;
  if (mustFilterAssigned(req.user, 'disputes.view_all') || assigned === 'me') {
    filter.assignedTo = req.user._id;
  } else if (assigned === 'unassigned') {
    filter.$and = [{ $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }] }];
  } else if (assigned && assigned !== 'all') {
    filter.assignedTo = assigned;
  }
  const [disputes, total] = await Promise.all([
    Dispute.find(filter)
      .populate('order', 'orderNumber status total')
      .populate('vendor', 'shopName phone email')
      .populate('openedBy', 'name email')
      .populate('assignedTo', 'name email staffRole')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Dispute.countDocuments(filter),
  ]);
  res.json({ disputes, total, page, pages: Math.ceil(total / limit) });
}

export async function adminResolveDispute(req, res) {
  const dispute = await Dispute.findById(req.params.id);
  if (!dispute) throw ApiError.notFound('Dispute not found');
  const { mustFilterAssigned } = await import('../constants/permissions.js');
  if (mustFilterAssigned(req.user, 'disputes.view_all') && String(dispute.assignedTo || '') !== String(req.user._id)) {
    throw ApiError.forbidden('This dispute is not assigned to you');
  }
  const { decision, resolution } = req.body;
  if (!['resolved_buyer', 'resolved_vendor', 'closed'].includes(decision)) {
    throw ApiError.badRequest('Invalid decision');
  }
  dispute.status = decision;
  dispute.resolution = resolution || decision;
  dispute.resolvedBy = req.user._id;
  dispute.resolvedAt = new Date();
  await dispute.save();

  const order = await Order.findById(dispute.order);
  let refund = null;
  if (order) {
    order.disputeStatus = decision;
    if (decision === 'resolved_buyer' && order.status === 'disputed') {
      order.status = 'cancelled';
      order.statusHistory.push({ status: 'cancelled', note: `Dispute resolved for buyer: ${dispute.resolution}`, by: req.user._id });
      await order.save();
      try {
        const { refundOrder } = await import('../services/refunds.js');
        refund = await refundOrder(order._id, {
          reason: `Dispute resolved for buyer: ${dispute.resolution}`,
          by: req.user._id,
        });
      } catch (err) {
        console.error('Dispute refund failed:', err.message);
      }
    } else if (order.status === 'disputed') {
      order.status = order.deliveredAt ? 'delivered' : 'processing';
      order.statusHistory.push({
        status: order.status,
        note: `Dispute ${decision}: ${dispute.resolution}`,
        by: req.user._id,
      });
      await order.save();
    } else {
      await order.save();
    }
  }

  res.json({ dispute, order: refund?.order || order, refund });
}
