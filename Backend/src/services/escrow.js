import Vendor from '../models/Vendor.js';
import { getSettings } from './settings.js';

/** Compute commission + vendor earn for a line total. */
export function splitLine(lineTotal, settings) {
  const enabled = settings.marketplace?.commissionEnabled !== false;
  const rate = enabled ? Number(settings.marketplace?.commissionPercent ?? 2) : 0;
  const commissionAmount = Math.round(((lineTotal * rate) / 100) * 100) / 100;
  const vendorEarns = Math.round((lineTotal - commissionAmount) * 100) / 100;
  return { commissionRate: rate, commissionAmount, vendorEarns };
}

/** Move paid vendor lines into pending wallet (held until receipt confirmed). */
export async function holdEscrowForOrder(order) {
  const settings = await getSettings();
  if (settings.marketplace?.escrowEnabled === false) return order;

  const byVendor = new Map();
  for (const item of order.items) {
    if (!item.vendor || item.kind === 'combo') continue;
    if (item.escrowStatus && item.escrowStatus !== 'none') continue;
    const lineTotal = item.price * item.quantity;
    const split = splitLine(lineTotal, settings);
    item.lineTotal = lineTotal;
    item.commissionRate = split.commissionRate;
    item.commissionAmount = split.commissionAmount;
    item.vendorEarns = split.vendorEarns;
    item.escrowStatus = 'held';
    const key = String(item.vendor);
    const cur = byVendor.get(key) || { pending: 0, commission: 0 };
    cur.pending += split.vendorEarns;
    cur.commission += split.commissionAmount;
    byVendor.set(key, cur);
  }

  order.commissionTotal = order.items.reduce((s, i) => s + (i.commissionAmount || 0), 0);
  order.vendorPayoutTotal = order.items.reduce((s, i) => s + (i.vendorEarns || 0), 0);
  if (order.paymentStatus === 'paid') order.paymentStatus = 'held_in_escrow';

  for (const [vendorId, amounts] of byVendor) {
    await Vendor.findByIdAndUpdate(vendorId, {
      $inc: {
        'wallet.pendingBalance': amounts.pending,
        'wallet.lifetimeCommission': amounts.commission,
        'stats.ordersReceived': 1,
      },
    });
  }
  return order;
}

/** After buyer confirms receipt: pending → available on vendor wallets. */
export async function releaseEscrowForOrder(order) {
  const byVendor = new Map();
  for (const item of order.items) {
    if (!item.vendor || item.escrowStatus !== 'held') continue;
    item.escrowStatus = 'released';
    item.releasedAt = new Date();
    const key = String(item.vendor);
    byVendor.set(key, (byVendor.get(key) || 0) + (item.vendorEarns || 0));
  }

  for (const [vendorId, amount] of byVendor) {
    await Vendor.findByIdAndUpdate(vendorId, {
      $inc: {
        'wallet.pendingBalance': -amount,
        'wallet.availableBalance': amount,
        'wallet.lifetimeEarnings': amount,
        'stats.ordersCompleted': 1,
      },
    });
  }

  order.escrowReleasedAt = new Date();
  order.paymentStatus = 'released';
  return order;
}

/** Reverse held (or released) escrow back off vendor wallets after refund/cancel/dispute. */
export async function refundEscrowForOrder(order) {
  const pendingByVendor = new Map();
  const availableByVendor = new Map();

  for (const item of order.items) {
    if (!item.vendor) continue;
    const earn = item.vendorEarns || 0;
    if (!earn) continue;
    const key = String(item.vendor);
    if (item.escrowStatus === 'held') {
      pendingByVendor.set(key, (pendingByVendor.get(key) || 0) + earn);
      item.escrowStatus = 'refunded';
    } else if (item.escrowStatus === 'released') {
      availableByVendor.set(key, (availableByVendor.get(key) || 0) + earn);
      item.escrowStatus = 'refunded';
    }
  }

  for (const [vendorId, amount] of pendingByVendor) {
    await Vendor.findByIdAndUpdate(vendorId, { $inc: { 'wallet.pendingBalance': -amount } });
  }
  for (const [vendorId, amount] of availableByVendor) {
    await Vendor.findByIdAndUpdate(vendorId, {
      $inc: { 'wallet.availableBalance': -amount, 'wallet.lifetimeEarnings': -amount },
    });
  }

  order.paymentStatus = 'refunded';
  return order;
}
