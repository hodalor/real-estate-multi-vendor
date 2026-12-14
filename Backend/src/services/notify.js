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

  async signupOtpEmail(email, code) {
    return sendResendEmail({
      to: email,
      subject: `${code} is your NovaHomes code`,
      text: `Your NovaHomes verification code is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.`,
      html: `<p>Your NovaHomes verification code is <strong style="font-size:22px;letter-spacing:4px">${code}</strong></p><p>It expires in 10 minutes. If you did not request this, you can ignore this email.</p>`,
    });
  },

  async signupOtpSms(phone, code) {
    return sendHubtelSms({
      to: phone,
      message: `NovaHomes code: ${code}. Expires in 10 minutes.`,
    });
  },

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

  async viewingRequested({ buyer, vendor, product, inquiry }) {
    const when = inquiry.preferredViewingAt
      ? new Date(inquiry.preferredViewingAt).toLocaleString('en-GB')
      : 'a time they chose';
    const listingUrl = `${env.webUrl}/p/${product.slug}`;
    const hubUrl = `${env.webUrl}/seller/viewings`;
    await Promise.all([
      sendResendEmail({
        to: vendor?.email,
        subject: `New viewing request · ${product.name}`,
        text: `${buyer?.name || 'A buyer'} requested a viewing of ${product.name} on ${when}. Open lister hub: ${hubUrl}`,
        html: `<p><strong>${buyer?.name || 'A buyer'}</strong> requested a viewing of <a href="${listingUrl}">${product.name}</a> on <strong>${when}</strong>.</p><p>Phone: ${inquiry.phone || buyer?.phone || '—'}</p><p><a href="${hubUrl}">Accept or decline in your lister hub</a></p>`,
      }),
      sendHubtelSms({
        to: vendor?.phone,
        message: `NovaHomes: Viewing request for ${product.name} on ${when}. Reply in your lister hub.`,
      }),
      sendResendEmail({
        to: inquiry.email || buyer?.email,
        subject: `Viewing requested · ${product.name}`,
        text: `We sent your viewing request for ${product.name} (${when}) to the lister. They will accept or decline.`,
        html: `<p>Your viewing request for <a href="${listingUrl}">${product.name}</a> (${when}) was sent. The owner will confirm if they are free.</p>`,
      }),
    ]);
  },

  async viewingDecided({ buyer, vendor, product, inquiry }) {
    const when = inquiry.proposedViewingAt || inquiry.preferredViewingAt;
    const whenLabel = when ? new Date(when).toLocaleString('en-GB') : '';
    const listingUrl = `${env.webUrl}/p/${product.slug}`;
    const accountUrl = `${env.webUrl}/account`;
    const status = inquiry.status;
    let subject = `Viewing update · ${product.name}`;
    let text = `Your viewing for ${product.name} was updated: ${status}.`;
    if (status === 'accepted') {
      subject = `Viewing accepted · ${product.name}`;
      text = `${vendor?.shopName || 'The lister'} accepted your viewing of ${product.name} on ${whenLabel}.`;
    } else if (status === 'proposed') {
      subject = `New viewing time · ${product.name}`;
      text = `${vendor?.shopName || 'The lister'} proposed ${whenLabel} for ${product.name}. Accept it in My viewings.`;
    } else if (status === 'declined') {
      subject = `Viewing declined · ${product.name}`;
      text = `${vendor?.shopName || 'The lister'} is not available at that time${inquiry.proposedViewingAt ? `. They proposed ${whenLabel}` : ''}.`;
    }
    await Promise.all([
      sendResendEmail({
        to: inquiry.email || buyer?.email,
        subject,
        text: `${text} ${accountUrl}`,
        html: `<p>${text}</p>${inquiry.vendorNote ? `<p>Note: ${inquiry.vendorNote}</p>` : ''}<p><a href="${listingUrl}">View listing</a> · <a href="${accountUrl}">My viewings</a></p>`,
      }),
      sendHubtelSms({
        to: inquiry.phone || buyer?.phone,
        message: `NovaHomes: ${text}`,
      }),
    ]);
  },

  async listingReported(report, product, reporter) {
    const to = env.email.support;
    if (!to) {
      console.log(`[email:dev] listing reported ${product?.name} by ${reporter?.email} reason=${report.reason}`);
      return { skipped: true };
    }
    return sendResendEmail({
      to,
      subject: `Listing reported · ${product.name}`,
      text: `${reporter?.email} reported ${product.name} (${report.reason}). Review in admin.`,
      html: `<p>${reporter?.name || reporter?.email} reported <strong>${product.name}</strong> (${report.reason}).</p><p>${report.details || ''}</p><p><a href="${env.adminUrl}/reports">Open reports</a></p>`,
    });
  },

  async savedSearchAlert(user, search, matches) {
    const links = matches
      .map((p) => `<li><a href="${env.webUrl}/p/${p.slug}">${p.name}</a></li>`)
      .join('');
    return sendResendEmail({
      to: user.email,
      subject: `${matches.length} new home${matches.length === 1 ? '' : 's'} match “${search.name}”`,
      text: `New listings match your saved search ${search.name}. ${env.webUrl}/listings`,
      html: `<p>Hi ${user.name},</p><p>New listings match <strong>${search.name}</strong>:</p><ul>${links}</ul><p><a href="${env.webUrl}/listings">Browse all</a></p>`,
    });
  },
};
