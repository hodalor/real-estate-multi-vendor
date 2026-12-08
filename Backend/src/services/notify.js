import { env } from '../config/env.js';

async function sendResendEmail({ to, subject, html, text }) {
  if (!to) return { skipped: true, reason: 'no_recipient' };
  if (!env.email.resendApiKey) {
    console.log(`[email:dev] to=${to} subject=${subject}\n${text || html}`);
    return { mocked: true };
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.email.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.email.from,
      to: [to],
      subject,
      html,
      text,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('Resend error:', data);
    return { ok: false, error: data };
  }
  return { ok: true, id: data.id };
}

async function sendHubtelSms({ to, message }) {
  if (!to) return { skipped: true, reason: 'no_phone' };
  const phone = String(to).replace(/\s+/g, '');
  if (!env.sms.hubtelClientId || !env.sms.hubtelClientSecret) {
    console.log(`[sms:dev] to=${phone} msg=${message}`);
    return { mocked: true };
  }
  const auth = Buffer.from(`${env.sms.hubtelClientId}:${env.sms.hubtelClientSecret}`).toString('base64');
  const url = `https://sms.hubtel.com/v1/messages/send?From=${encodeURIComponent(env.sms.senderId)}&To=${encodeURIComponent(phone)}&Content=${encodeURIComponent(message)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Basic ${auth}` },
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('Hubtel SMS error:', data);
    return { ok: false, error: data };
  }
  return { ok: true, data };
}

async function sendFcm({ tokens = [], title, body, data = {} }) {
  const list = tokens.filter(Boolean);
  if (!list.length) return { skipped: true };
  if (!env.fcmServerKey) {
    console.log(`[fcm:dev] tokens=${list.length} title=${title} body=${body}`);
    return { mocked: true };
  }
  const res = await fetch('https://fcm.googleapis.com/fcm/send', {
    method: 'POST',
    headers: {
      Authorization: `key=${env.fcmServerKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      registration_ids: list.slice(0, 500),
      notification: { title, body },
      data,
      priority: 'high',
    }),
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, json };
}

export const notify = {
  email: sendResendEmail,
  sms: sendHubtelSms,
  push: sendFcm,

  async orderPaid(user, order) {
    await Promise.all([
      sendResendEmail({
        to: user?.email,
        subject: `Payment received · ${order.orderNumber}`,
        text: `Hi ${user?.name || 'there'}, we received payment for order ${order.orderNumber} (GH₵${order.total}). Track it at ${env.webUrl}/orders/${order._id}`,
        html: `<p>Hi ${user?.name || 'there'},</p><p>Payment received for <strong>${order.orderNumber}</strong> (GH₵${order.total}).</p><p><a href="${env.webUrl}/orders/${order._id}">Track order</a></p>`,
      }),
      sendHubtelSms({
        to: user?.phone || order.shippingAddress?.phone,
        message: `NovaHomes: Payment received for ${order.orderNumber}. Track: ${env.webUrl}/orders/${order._id}`,
      }),
      sendFcm({
        tokens: user?.fcmTokens || [],
        title: 'Payment received',
        body: `Order ${order.orderNumber} is confirmed.`,
        data: { orderId: String(order._id) },
      }),
    ]);
  },

  async passwordReset(user, resetUrl) {
    return sendResendEmail({
      to: user.email,
      subject: 'Reset your NovaHomes password',
      text: `Reset your password: ${resetUrl}\nThis link expires in 1 hour.`,
      html: `<p>Hi ${user.name},</p><p><a href="${resetUrl}">Reset your password</a></p><p>This link expires in 1 hour. If you did not request this, ignore this email.</p>`,
    });
  },

  async emailVerification(user, verifyUrl) {
    return sendResendEmail({
      to: user.email,
      subject: 'Verify your NovaHomes email',
      text: `Verify your email: ${verifyUrl}`,
      html: `<p>Hi ${user.name},</p><p><a href="${verifyUrl}">Verify your email</a></p>`,
    });
  },

  async refundProcessed(user, order, amount) {
    return sendResendEmail({
      to: user?.email,
      subject: `Refund processed · ${order.orderNumber}`,
      text: `A refund of GH₵${amount} for order ${order.orderNumber} has been initiated.`,
      html: `<p>A refund of <strong>GH₵${amount}</strong> for order <strong>${order.orderNumber}</strong> has been initiated to your original payment method.</p>`,
    });
  },
};
