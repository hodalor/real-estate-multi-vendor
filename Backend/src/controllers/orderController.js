import crypto from 'node:crypto';
import Order, { ORDER_STATUSES, PAYMENT_STATUSES } from '../models/Order.js';
import Product from '../models/Product.js';
import Combo, { describeCombo } from '../models/Combo.js';
import { ApiError, paginate } from '../utils/ApiError.js';
import { computeDeliveryFee, getSettings } from '../services/settings.js';
import {
  adjustComboSold,
  releaseOrderStock,
  releaseRequirements,
  requirementsFromItems,
  reserveStock,
} from '../services/inventory.js';
import { isOnlineMethod, startPayment, verifyAndApply } from '../services/payments/index.js';
import { holdEscrowForOrder, releaseEscrowForOrder, splitLine } from '../services/escrow.js';

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function buildItems(lines, settings) {
  if (!Array.isArray(lines) || lines.length === 0) throw ApiError.badRequest('Your cart is empty');

  const productQty = new Map();
  const comboQty = new Map();
  for (const line of lines) {
    const qty = Math.max(1, parseInt(line.quantity, 10) || 1);
    if (line.combo) comboQty.set(String(line.combo), (comboQty.get(String(line.combo)) || 0) + qty);
    else if (line.product) productQty.set(String(line.product), (productQty.get(String(line.product)) || 0) + qty);
  }

  const products = await Product.find({ _id: { $in: [...productQty.keys()] }, status: 'active' });
  if (products.length !== productQty.size) throw ApiError.badRequest('A product in your cart is no longer available');

  const combos = await Combo.find({ _id: { $in: [...comboQty.keys()] } })
    .populate('promotion')
    .populate('items.product');
  if (combos.length !== comboQty.size) throw ApiError.badRequest('A combo in your cart is no longer available');

  const items = products.map((p) => {
    const quantity = productQty.get(String(p._id));
    const lineTotal = p.price * quantity;
    const split = splitLine(lineTotal, settings);
    return {
      kind: 'product',
      product: p._id,
      vendor: p.vendor || undefined,
      name: p.name,
      image: p.images?.[0],
      price: p.price,
      costPrice: p.costPrice || 0,
      quantity,
      lineTotal,
      commissionRate: split.commissionRate,
      commissionAmount: split.commissionAmount,
      vendorEarns: split.vendorEarns,
      escrowStatus: 'none',
    };
  });

  for (const combo of combos) {
    const d = describeCombo(combo);
    if (!d.available) throw ApiError.badRequest(`"${combo.name}" is no longer available`);
    items.push({
      kind: 'combo',
      combo: combo._id,
      name: combo.name,
      image: combo.image || d.items[0]?.product?.images?.[0],
      price: combo.price,
      costPrice: d.costPrice,
      quantity: comboQty.get(String(combo._id)),
      components: d.items.map((i) => ({
        product: i.product._id,
        name: i.product.name,
        image: i.product.images?.[0],
        quantity: i.quantity,
      })),
      escrowStatus: 'none',
    });
  }
  return items;
}

/** Group cart lines: one bucket per vendor (+ platform for combos / no-vendor). */
function groupItemsByVendor(items) {
  const groups = new Map();
  for (const item of items) {
    const key = item.vendor ? String(item.vendor) : 'platform';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return groups;
}

export async function quote(req, res) {
  const settings = await getSettings();
  let subtotal = 0;
  let vendorCount = 0;
  try {
    const items = await buildItems(req.body.items, settings);
    subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    vendorCount = groupItemsByVendor(items).size;
  } catch {
    // best-effort
  }
  const deliveryFee = computeDeliveryFee(settings, subtotal);
  res.json({
    subtotal,
    deliveryFee,
    total: subtotal + deliveryFee,
    vendorCount,
    freeDeliveryThreshold: settings.store.freeDeliveryThreshold,
    fulfillmentMode: settings.marketplace.fulfillmentMode,
    shareCustomerContact: settings.marketplace.shareCustomerContactWithVendor,
  });
}

export async function createOrder(req, res) {
  const { items: lines, shippingAddress, paymentMethod = 'cash_on_delivery', notes, channel = 'web' } = req.body;
  const settings = await getSettings();

  const method = settings.payments.methods.find((m) => m.key === paymentMethod && m.enabled);
  if (!method) throw ApiError.badRequest('This payment method is not available. Please choose another.');
  if (settings.apps.maintenanceMode) throw new ApiError(503, settings.apps.maintenanceMessage);

  const online = isOnlineMethod(paymentMethod);
  const items = await buildItems(lines, settings);
  if (items.some((i) => i.kind === 'product' && !i.vendor)) {
    throw ApiError.badRequest('Every product must belong to a vendor. Contact support for this cart.');
  }

  const requirements = requirementsFromItems(items);
  await reserveStock(requirements);

  const groups = groupItemsByVendor(items);
  const groupId = crypto.randomBytes(8).toString('hex');
  const date = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const groupNumber = `GRP-${date}-${Math.floor(1000 + Math.random() * 9000)}`;
  const cartSubtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const deliveryFee = computeDeliveryFee(settings, cartSubtotal);
  const groupTotal = cartSubtotal + deliveryFee;
  const fulfillmentMode = settings.marketplace.shareCustomerContactWithVendor
    ? 'direct_to_vendor'
    : settings.marketplace.fulfillmentMode;
  const shareCustomerContact = Boolean(settings.marketplace.shareCustomerContactWithVendor);
  const slaHours = settings.marketplace.vendorReminderHours || 24;
  const slaDeadlineAt = new Date(Date.now() + slaHours * 3600000);
  const status = online ? 'awaiting_payment' : 'pending';

  const address = {
    ...shippingAddress,
    email: shippingAddress.email || req.user.email,
  };

  let created = [];
  try {
    let index = 0;
    for (const [vendorKey, groupItems] of groups) {
      const subtotal = groupItems.reduce((s, i) => s + i.price * i.quantity, 0);
      const isPrimary = index === 0;
      const fee = isPrimary ? deliveryFee : 0;
      const order = await Order.create({
        customer: req.user._id,
        groupId,
        groupNumber,
        isGroupPrimary: isPrimary,
        items: groupItems,
        vendors: vendorKey === 'platform' ? [] : [vendorKey],
        primaryVendor: vendorKey === 'platform' ? undefined : vendorKey,
        shippingAddress: address,
        fulfillmentMode,
        shareCustomerContact,
        subtotal,
        deliveryFee: fee,
        commissionTotal: groupItems.reduce((s, i) => s + (i.commissionAmount || 0), 0),
        vendorPayoutTotal: groupItems.reduce((s, i) => s + (i.vendorEarns || 0), 0),
        total: subtotal + fee,
        groupTotal,
        paymentMethod,
        notes,
        channel: ['web', 'mobile'].includes(channel) ? channel : 'web',
        status,
        slaDeadlineAt,
        statusHistory: [
          {
            status,
            note: online
              ? `Waiting for payment (part of ${groupNumber})`
              : `Order placed (part of ${groupNumber})`,
            by: req.user._id,
          },
        ],
      });
      created.push(order);
      index += 1;
    }
    await adjustComboSold(items, 1);
  } catch (err) {
    for (const o of created) {
      try {
        await Order.findByIdAndDelete(o._id);
      } catch {
        /* ignore */
      }
    }
    await releaseRequirements(requirements);
    throw err;
  }

  const primary = created.find((o) => o.isGroupPrimary) || created[0];

  if (!online) {
    return res.status(201).json({
      order: primary,
      orders: created,
      groupId,
      groupNumber,
      groupTotal,
    });
  }

  try {
    const payment = await startPayment(primary, req.user);
    const refreshed = await Order.find({ groupId });
    res.status(201).json({
      order: refreshed.find((o) => o.isGroupPrimary) || refreshed[0],
      orders: refreshed,
      groupId,
      groupNumber,
      groupTotal,
      payment,
    });
  } catch (err) {
    for (const o of created) {
      o.status = 'cancelled';
      o.statusHistory.push({ status: 'cancelled', note: `Payment could not start: ${err.message}` });
      await o.save();
      await releaseOrderStock(o);
    }
    throw err;
  }
}

export async function payOrder(req, res) {
  const order = await Order.findOne({ _id: req.params.id, customer: req.user._id });
  if (!order) throw ApiError.notFound('Order not found');
  if (order.status !== 'awaiting_payment') throw ApiError.badRequest('This order does not need payment');
  const primary = order.groupId
    ? (await Order.findOne({ groupId: order.groupId, isGroupPrimary: true })) || order
    : order;
  const payment = await startPayment(primary, req.user);
  res.json({ order: primary, payment });
}

export async function verifyPayment(req, res) {
  const order = await verifyAndApply(req.params.reference);
  if (String(order.customer) !== String(req.user._id) && req.user.role !== 'admin') throw ApiError.notFound('Order not found');
  const siblings = order.groupId ? await Order.find({ groupId: order.groupId }).select('_id orderNumber status paymentStatus') : [order];
  res.json({
    orderId: order._id,
    status: order.status,
    paymentStatus: order.paymentStatus,
    orderNumber: order.orderNumber,
    groupId: order.groupId,
    orders: siblings,
  });
}

export async function myOrders(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = { customer: req.user._id };
  const [orders, total] = await Promise.all([
    Order.find(filter).select('-items.costPrice').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);
  res.json({ orders, total, page, pages: Math.ceil(total / limit) });
}

export async function getOrder(req, res) {
  const order = await Order.findById(req.params.id)
    .populate('customer', 'name email phone')
    .populate('vendors', 'shopName slug badge phone email')
    .populate('primaryVendor', 'shopName slug badge phone email')
    .populate('assignedTo', 'name email staffRole');
  if (!order) throw ApiError.notFound('Order not found');
  const isOwner = String(order.customer._id) === String(req.user._id);
  if (!isOwner && req.user.role !== 'admin') throw ApiError.notFound('Order not found');
  if (req.user.role === 'admin') {
    const { mustFilterAssigned, hasPermission } = await import('../constants/permissions.js');
    if (!hasPermission(req.user, 'orders.view') && !hasPermission(req.user, 'orders.manage')) {
      throw ApiError.forbidden('You do not have permission to view orders');
    }
    if (mustFilterAssigned(req.user, 'orders.view_all') && String(order.assignedTo?._id || order.assignedTo || '') !== String(req.user._id)) {
      throw ApiError.forbidden('This order is not assigned to you');
    }
  }
  const json = order.toObject();
  if (req.user.role !== 'admin') json.items.forEach((i) => delete i.costPrice);
  let siblings = [];
  if (order.groupId) {
    siblings = await Order.find({ groupId: order.groupId })
      .select('orderNumber status paymentStatus total primaryVendor subtotal deliveryFee')
      .populate('primaryVendor', 'shopName slug badge');
  }
  res.json({ order: json, siblings });
}

export async function cancelMyOrder(req, res) {
  const order = await Order.findOne({ _id: req.params.id, customer: req.user._id });
  if (!order) throw ApiError.notFound('Order not found');
  if (!['awaiting_payment', 'pending', 'confirmed'].includes(order.status)) {
    throw ApiError.badRequest('This order can no longer be cancelled');
  }
  if (['paid', 'held_in_escrow', 'released'].includes(order.paymentStatus)) {
    throw ApiError.badRequest('Paid orders must be cancelled by our support team');
  }
  const toCancel = order.groupId && order.status === 'awaiting_payment'
    ? await Order.find({ groupId: order.groupId, status: { $in: ['awaiting_payment', 'pending', 'confirmed'] } })
    : [order];
  for (const o of toCancel) {
    o.status = 'cancelled';
    o.statusHistory.push({ status: 'cancelled', note: req.body.reason || 'Cancelled by customer', by: req.user._id });
    await o.save();
    await releaseOrderStock(o);
  }
  res.json({ order: toCancel.find((o) => String(o._id) === String(order._id)) || toCancel[0], cancelled: toCancel.length });
}

export async function listOrders(req, res) {
  const { status, paymentStatus, q, from, to, vendor, delayed, hub, assigned } = req.query;
  const { page, limit, skip } = paginate(req.query);
  const filter = {};
  if (status) filter.status = status;
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (vendor) filter.vendors = vendor;
  if (hub === 'queue') filter.status = { $in: ['ready_for_pickup', 'at_hub'] };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [
      { orderNumber: rx },
      { groupNumber: rx },
      { 'shippingAddress.fullName': rx },
      { 'shippingAddress.phone': rx },
      { 'payment.reference': rx },
      { 'hub.name': rx },
    ];
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }
  if (delayed === 'true') {
    const settings = await getSettings();
    const hours = settings.marketplace.vendorReminderHours || 24;
    filter.status = { $in: ['pending', 'confirmed', 'processing', 'ready_for_pickup'] };
    filter.createdAt = { ...(filter.createdAt || {}), $lte: new Date(Date.now() - hours * 3600000) };
  }

  const { mustFilterAssigned } = await import('../constants/permissions.js');
  if (mustFilterAssigned(req.user, 'orders.view_all') || assigned === 'me') {
    filter.assignedTo = req.user._id;
  } else if (assigned === 'unassigned') {
    filter.$and = [...(filter.$and || []), { $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }] }];
  } else if (assigned && assigned !== 'all') {
    filter.assignedTo = assigned;
  }

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('customer', 'name email')
      .populate('primaryVendor', 'shopName phone email badge')
      .populate('assignedTo', 'name email staffRole')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Order.countDocuments(filter),
  ]);
  res.json({ orders, total, page, pages: Math.ceil(total / limit) });
}

export async function updateOrderStatus(req, res) {
  const { status, note, paymentStatus, hub, tracking } = req.body;
  const order = await Order.findById(req.params.id);
  if (!order) throw ApiError.notFound('Order not found');
  const { mustFilterAssigned } = await import('../constants/permissions.js');
  if (mustFilterAssigned(req.user, 'orders.view_all') && String(order.assignedTo || '') !== String(req.user._id)) {
    throw ApiError.forbidden('This order is not assigned to you');
  }

  if (tracking && typeof tracking === 'object') {
    order.tracking = {
      carrier: tracking.carrier || order.tracking?.carrier,
      trackingNumber: tracking.trackingNumber || order.tracking?.trackingNumber,
      trackingUrl: tracking.trackingUrl || order.tracking?.trackingUrl,
      updatedAt: new Date(),
    };
  }

  if (paymentStatus && paymentStatus !== order.paymentStatus) {
    if (!PAYMENT_STATUSES.includes(paymentStatus)) throw ApiError.badRequest('Invalid payment status');
    order.paymentStatus = paymentStatus;
    if (paymentStatus === 'paid') {
      order.paidAt = new Date();
      if (order.status === 'awaiting_payment') {
        order.status = 'pending';
        order.statusHistory.push({
          status: 'pending',
          note: note || 'Payment confirmed manually by admin',
          by: req.user._id,
        });
      }
      await holdEscrowForOrder(order);
      if (order.groupId) {
        const siblings = await Order.find({ groupId: order.groupId, _id: { $ne: order._id } });
        for (const s of siblings) {
          if (['paid', 'held_in_escrow', 'released'].includes(s.paymentStatus)) continue;
          s.paymentStatus = 'paid';
          s.paidAt = new Date();
          if (s.status === 'awaiting_payment') {
            s.status = 'pending';
            s.statusHistory.push({ status: 'pending', note: 'Payment confirmed with group', by: req.user._id });
          }
          await holdEscrowForOrder(s);
          await s.save();
        }
      }
    }
  }

  if (hub) {
    order.hub = {
      name: hub.name,
      region: hub.region,
      city: hub.city,
      address: hub.address,
      phone: hub.phone,
    };
    order.hubSelectedAt = order.hubSelectedAt || new Date();
  }

  if (status && status !== order.status) {
    if (!ORDER_STATUSES.includes(status)) throw ApiError.badRequest('Invalid status');
    if (order.status === 'cancelled') throw ApiError.badRequest('Cancelled orders cannot be reopened');
    if (order.status === 'receipt_confirmed') throw ApiError.badRequest('Order is complete');
    if (order.status === 'awaiting_payment' && status !== 'cancelled') {
      throw ApiError.badRequest('This order is awaiting online payment. Mark it as paid first, or cancel it.');
    }
    order.status = status;
    order.statusHistory.push({ status, note, by: req.user._id });
    if (status === 'cancelled') await releaseOrderStock(order);
    if (status === 'at_hub') {
      order.hubReceivedAt = new Date();
      order.hubReceivedBy = req.user._id;
    }
    if (status === 'delivered') {
      order.deliveredAt = new Date();
      if (order.paymentMethod === 'cash_on_delivery' && order.paymentStatus === 'unpaid') {
        order.paymentStatus = 'paid';
        order.paidAt = new Date();
        await holdEscrowForOrder(order);
      }
    }
    if (status === 'receipt_confirmed') {
      order.receiptConfirmedAt = new Date();
      order.receiptConfirmedBy = req.user._id;
      await releaseEscrowForOrder(order);
    }
  }

  await order.save();
  await order.populate('customer', 'name email phone');
  await order.populate('primaryVendor', 'shopName phone email badge');
  res.json({ order });
}

/** Hub staff: mark goods received at selected hub. */
export async function receiveAtHub(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order) throw ApiError.notFound('Order not found');
  const { mustFilterAssigned } = await import('../constants/permissions.js');
  if (mustFilterAssigned(req.user, 'orders.view_all') && String(order.assignedTo || '') !== String(req.user._id)) {
    throw ApiError.forbidden('This order is not assigned to you');
  }
  if (!['ready_for_pickup', 'processing'].includes(order.status)) {
    throw ApiError.badRequest('Order must be ready for hub drop-off first');
  }
  order.status = 'at_hub';
  order.hubReceivedAt = new Date();
  order.hubReceivedBy = req.user._id;
  order.statusHistory.push({ status: 'at_hub', note: req.body.note || 'Received at hub', by: req.user._id });
  await order.save();
  res.json({ order });
}
