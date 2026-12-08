import Order from '../models/Order.js';
import User from '../models/User.js';
import { paystack } from './payments/paystack.js';
import { refundEscrowForOrder } from './escrow.js';
import { notify } from './notify.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Refund a paid/escrowed order via Paystack (when online) and unwind vendor escrow.
 * amountGhs optional — defaults to full amountPaid/total.
 */
export async function refundOrder(orderId, { amountGhs, reason, by } = {}) {
  const order = await Order.findById(orderId);
  if (!order) throw ApiError.notFound('Order not found');

  if (!['paid', 'held_in_escrow', 'released'].includes(order.paymentStatus) && order.paymentStatus !== 'refunded') {
    // Still allow escrow unwind for COD / manual
  }

  const amount = amountGhs != null ? Number(amountGhs) : order.payment?.amountPaid || order.total;
  if (!Number.isFinite(amount) || amount <= 0) throw ApiError.badRequest('Invalid refund amount');

  let gateway = null;
  const reference = order.payment?.reference;
  const online = ['mobile_money', 'card'].includes(order.paymentMethod) && reference;

  if (online && order.paymentStatus !== 'refunded') {
    try {
      gateway = await paystack.refund({
        reference,
        amount: amount < (order.payment?.amountPaid || order.total) ? amount : undefined,
        merchantNote: reason || `Refund for ${order.orderNumber}`,
      });
    } catch (err) {
      // If already refunded at gateway, continue with local unwind
      if (!/already/i.test(err.message || '')) throw err;
    }
  }

  await refundEscrowForOrder(order);
  order.paymentStatus = 'refunded';
  order.statusHistory.push({
    status: order.status,
    note: `Refund GH₵${amount}${reason ? `: ${reason}` : ''}`,
    by,
    at: new Date(),
  });
  if (!order.payment) order.payment = {};
  order.payment.refund = {
    amount,
    reference: gateway?.transaction?.reference || gateway?.id || reference,
    at: new Date(),
    raw: gateway || undefined,
  };
  await order.save();

  const customer = await User.findById(order.customer);
  await notify.refundProcessed(customer, order, amount).catch(() => {});

  return { order, gateway, amount };
}
