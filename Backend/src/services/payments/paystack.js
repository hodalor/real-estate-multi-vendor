import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';

const CHANNELS = { mobile_money: ['mobile_money'], card: ['card'] };

async function call(path, { method = 'GET', body } = {}) {
  if (!env.paystack.secretKey) throw new ApiError(503, 'Paystack is not configured yet. Add PAYSTACK_SECRET_KEY to the API .env');
  const res = await fetch(`${env.paystack.baseUrl}${path}`, {
    method,
    headers: { Authorization: `Bearer ${env.paystack.secretKey}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.status === false) {
    throw new ApiError(502, `Paystack: ${data.message || `request failed (${res.status})`}`);
  }
  return data.data;
}

export const paystack = {
  key: 'paystack',

  async initialize({ order, email, reference, callbackUrl }) {
    const data = await call('/transaction/initialize', {
      method: 'POST',
      body: {
        email,
        amount: Math.round(order.total * 100),
        currency: 'GHS',
        reference,
        channels: CHANNELS[order.paymentMethod],
        callback_url: callbackUrl,
        metadata: { orderId: String(order._id), orderNumber: order.orderNumber, source: order.channel },
      },
    });
    return { reference: data.reference, authorizationUrl: data.authorization_url };
  },

  /** Returns { paid, amount (GHS), gatewayChannel, reference } */
  async verify(reference) {
    const data = await call(`/transaction/verify/${encodeURIComponent(reference)}`);
    return {
      paid: data.status === 'success' && data.currency === 'GHS',
      status: data.status,
      amount: (data.amount || 0) / 100,
      gatewayChannel: data.channel,
      reference: data.reference,
    };
  },

  verifyWebhook(rawBody, signature) {
    if (!env.paystack.secretKey || !rawBody || !signature) return false;
    const hash = crypto.createHmac('sha512', env.paystack.secretKey).update(rawBody).digest('hex');
    const a = Buffer.from(hash);
    const b = Buffer.from(String(signature));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },

  /** Create a MoMo/bank transfer recipient for vendor payouts. */
  async createTransferRecipient({ name, accountNumber, bankCode, type = 'mobile_money' }) {
    return call('/transferrecipient', {
      method: 'POST',
      body: {
        type, // mobile_money | nuban
        name,
        account_number: accountNumber,
        bank_code: bankCode,
        currency: 'GHS',
      },
    });
  },

  async initiateTransfer({ amount, recipientCode, reason, reference }) {
    return call('/transfer', {
      method: 'POST',
      body: {
        source: 'balance',
        amount: Math.round(amount * 100),
        recipient: recipientCode,
        reason: reason || 'Vendor payout',
        reference,
        currency: 'GHS',
      },
    });
  },

  /** Full or partial refund of a successful charge (amount in GHS). */
  async refund({ reference, amount, merchantNote }) {
    const body = { transaction: reference, currency: 'GHS' };
    if (amount != null) body.amount = Math.round(Number(amount) * 100);
    if (merchantNote) body.merchant_note = merchantNote;
    return call('/refund', { method: 'POST', body });
  },
};
