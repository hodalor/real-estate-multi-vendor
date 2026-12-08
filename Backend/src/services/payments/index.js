import crypto from 'node:crypto';
import Order from '../../models/Order.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { getSettings } from '../settings.js';
import { holdEscrowForOrder } from '../escrow.js';
import { adjustComboSold, releaseOrderStock, requirementsFromItems, reserveStock } from '../inventory.js';
import { paystack } from './paystack.js';

const PROVIDERS = { paystack };

export function isOnlineMethod(method) {
  return method === 'mobile_money' || method === 'card';
}

export async function getActiveChannel() {
  const settings = await getSettings();
  const channel = settings.payments.channels.find((c) => c.enabled && c.implemented && PROVIDERS[c.key]);
  if (!channel) throw new ApiError(503, 'Online payment is currently unavailable. Please choose another payment method.');
  return PROVIDERS[channel.key];
}

/** Charge the group total on the primary order; share reference across siblings. */
export async function startPayment(order, user) {
  const provider = await getActiveChannel();
  const settings = await getSettings();
  const chargeOrder = {
    ...order.toObject(),
    total: order.groupTotal || order.total,
    paymentMethod: order.paymentMethod,
  };
  const reference = `${order.groupNumber || order.orderNumber}-${crypto.randomBytes(3).toString('hex')}`.toUpperCase();
  const { authorizationUrl } = await provider.initialize({
    order: chargeOrder,
    email: user.email,
    reference,
    callbackUrl: `${env.webUrl}/payment/callback`,
  });

  const paymentPatch = {
    channel: provider.key,
    reference,
    authorizationUrl,
    attempts: (order.payment?.attempts || 0) + 1,
    expiresAt: new Date(Date.now() + settings.store.paymentWindowMinutes * 60000),
  };

  const siblings = order.groupId
    ? await Order.find({ groupId: order.groupId, status: 'awaiting_payment' })
    : [order];

  for (const o of siblings) {
    o.payment = { ...o.payment?.toObject?.() || o.payment || {}, ...paymentPatch, attempts: (o.payment?.attempts || 0) + 1 };
    await o.save();
  }

  return { reference, authorizationUrl, groupId: order.groupId, amount: chargeOrder.total };
}

async function applyPaidToOrder(order, { amount, gatewayChannel, provider, expectedTotal }) {
  if (['paid', 'held_in_escrow', 'released'].includes(order.paymentStatus)) return order;

  order.paymentStatus = 'paid';
  order.paidAt = new Date();
  order.payment = order.payment || {};
  order.payment.gatewayChannel = gatewayChannel;
  order.payment.amountPaid = amount;
  const via = `${provider}${gatewayChannel ? ` (${gatewayChannel.replace('_', ' ')})` : ''}`;

  if (order.status === 'awaiting_payment') {
    order.status = 'pending';
    order.statusHistory.push({ status: 'pending', note: `Payment confirmed via ${via}` });
  } else if (order.status === 'cancelled') {
    try {
      await reserveStock(requirementsFromItems(order.items));
      await adjustComboSold(order.items, 1);
      order.status = 'pending';
      order.statusHistory.push({ status: 'pending', note: `Late payment via ${via}; order reinstated` });
    } catch {
      order.statusHistory.push({
        status: 'cancelled',
        note: `Paid via ${via} after expiry but stock is gone — refund required`,
      });
    }
  }

  if (order.status !== 'cancelled') await holdEscrowForOrder(order);
  await order.save();
  return order;
}

export async function markOrderPaid(order, { amount, gatewayChannel, provider }) {
  const expected = order.groupTotal || order.total;
  if (amount + 0.01 < expected) {
    order.statusHistory.push({
      status: order.status,
      note: `Underpayment received: GH₵${amount} of GH₵${expected}`,
    });
    await order.save();
    return order;
  }

  const siblings = order.groupId ? await Order.find({ groupId: order.groupId }) : [order];
  let primary = order;
  for (const o of siblings) {
    await applyPaidToOrder(o, { amount, gatewayChannel, provider, expectedTotal: expected });
    if (o.isGroupPrimary || String(o._id) === String(order._id)) primary = o;
  }
  return primary;
}

export async function verifyAndApply(reference) {
  const order = await Order.findOne({ 'payment.reference': reference });
  if (!order) throw ApiError.notFound('No order found for this payment');
  if (['paid', 'held_in_escrow', 'released'].includes(order.paymentStatus)) return order;
  const provider = PROVIDERS[order.payment.channel];
  if (!provider) throw ApiError.badRequest('Unknown payment channel');
  const result = await provider.verify(reference);
  if (result.paid) await markOrderPaid(order, { ...result, provider: provider.key });
  return order;
}

export function webhookProvider(key) {
  return PROVIDERS[key];
}

export async function expireUnpaidOrders() {
  const stale = await Order.find({ status: 'awaiting_payment', 'payment.expiresAt': { $lt: new Date() } });
  const seenGroups = new Set();
  for (const order of stale) {
    try {
      const provider = PROVIDERS[order.payment.channel];
      if (provider && order.payment.reference) {
        const r = await provider.verify(order.payment.reference);
        if (r.paid) {
          await markOrderPaid(order, { ...r, provider: provider.key });
          continue;
        }
      }
    } catch {
      // treat as unpaid
    }

    const key = order.groupId || String(order._id);
    if (seenGroups.has(key)) continue;
    seenGroups.add(key);

    const toCancel = order.groupId
      ? await Order.find({ groupId: order.groupId, status: 'awaiting_payment' })
      : [order];
    for (const o of toCancel) {
      const claimed = await Order.findOneAndUpdate(
        { _id: o._id, status: 'awaiting_payment' },
        {
          $set: { status: 'cancelled' },
          $push: { statusHistory: { status: 'cancelled', note: 'Payment not completed in time' } },
        },
        { returnDocument: 'after' }
      );
      if (claimed) await releaseOrderStock(claimed);
    }
  }
  return stale.length;
}
