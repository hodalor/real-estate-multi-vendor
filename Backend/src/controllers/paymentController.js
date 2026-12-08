import Order from '../models/Order.js';
import Payout from '../models/Payout.js';
import Vendor from '../models/Vendor.js';
import User from '../models/User.js';
import { markOrderPaid, webhookProvider } from '../services/payments/index.js';
import { notify } from '../services/notify.js';
import { refundOrder } from '../services/refunds.js';
import { ApiError } from '../utils/ApiError.js';

export async function paystackWebhook(req, res) {
  const provider = webhookProvider('paystack');
  if (!provider.verifyWebhook(req.rawBody, req.headers['x-paystack-signature'])) {
    return res.status(401).json({ message: 'Invalid signature' });
  }

  const { event, data } = req.body || {};

  try {
    if (event === 'charge.success' && data?.reference) {
      const order = await Order.findOne({ 'payment.reference': data.reference });
      if (order && data.currency === 'GHS') {
        await markOrderPaid(order, {
          amount: (data.amount || 0) / 100,
          gatewayChannel: data.channel,
          provider: 'paystack',
        });
        const customer = await User.findById(order.customer);
        await notify.orderPaid(customer, order).catch(() => {});
      }
    }

    if (event === 'transfer.success' || event === 'transfer.failed' || event === 'transfer.reversed') {
      const reference = data?.reference;
      if (reference) {
        const payout = await Payout.findOne({ 'transfer.reference': reference });
        if (payout) {
          payout.transfer = {
            ...(payout.transfer?.toObject?.() || payout.transfer || {}),
            status: data.status || event,
            transferCode: data.transfer_code || payout.transfer?.transferCode,
            raw: data,
          };
          if (event === 'transfer.success') {
            payout.status = 'paid';
            payout.processedAt = new Date();
          }
          if (event === 'transfer.failed' || event === 'transfer.reversed') {
            if (payout.status !== 'rejected') {
              payout.status = 'rejected';
              payout.adminNote = `Paystack ${event}: ${data.reason || data.status || ''}`.trim();
              await Vendor.findByIdAndUpdate(payout.vendor, {
                $inc: { 'wallet.availableBalance': payout.amount },
              });
            }
          }
          await payout.save();
        }
      }
    }

    if (event === 'refund.processed' && data?.transaction_reference) {
      const order = await Order.findOne({ 'payment.reference': data.transaction_reference });
      if (order && order.paymentStatus !== 'refunded') {
        order.paymentStatus = 'refunded';
        if (!order.payment) order.payment = {};
        order.payment.refund = {
          amount: (data.amount || 0) / 100,
          reference: data.transaction_reference,
          at: new Date(),
          raw: data,
        };
        await order.save();
      }
    }
  } catch (err) {
    console.error('Paystack webhook handler error:', err.message);
  }

  res.sendStatus(200);
}

/** Admin: refund an order (Paystack + escrow unwind) */
export async function adminRefundOrder(req, res) {
  const result = await refundOrder(req.params.id, {
    amountGhs: req.body.amount,
    reason: req.body.reason,
    by: req.user._id,
  });
  res.json(result);
}
