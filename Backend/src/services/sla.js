import Order from '../models/Order.js';
import Vendor from '../models/Vendor.js';
import VendorReminder from '../models/VendorReminder.js';
import { getSettings } from './settings.js';

const OPEN = ['pending', 'confirmed', 'processing', 'ready_for_pickup'];

/** Auto-remind vendors who are past SLA on open orders. */
export async function runSlaReminders() {
  const settings = await getSettings();
  const hours = settings.marketplace?.vendorReminderHours || 24;
  const cutoff = new Date(Date.now() - hours * 3600000);

  const delayed = await Order.find({
    status: { $in: OPEN },
    primaryVendor: { $ne: null },
    createdAt: { $lte: cutoff },
    $or: [
      { lastVendorReminderAt: { $exists: false } },
      { lastVendorReminderAt: null },
      { lastVendorReminderAt: { $lte: cutoff } },
    ],
  }).limit(50);

  let sent = 0;
  for (const order of delayed) {
    const vendorId = order.primaryVendor;
    if (!vendorId) continue;
    const message = `Auto reminder: Order ${order.orderNumber} has been at "${order.status}" beyond the ${hours}h SLA. Please process or drop at hub.`;
    await VendorReminder.create({
      order: order._id,
      vendor: vendorId,
      sentBy: order.customer, // system uses customer id as placeholder; note marks auto
      message,
      channel: 'in_app',
    });
    order.lastVendorReminderAt = new Date();
    order.reminderCount = (order.reminderCount || 0) + 1;
    order.statusHistory.push({ status: order.status, note: `SLA auto-reminder: ${message}` });
    if (!order.slaDeadlineAt) order.slaDeadlineAt = new Date(order.createdAt.getTime() + hours * 3600000);
    await order.save();
    await Vendor.findByIdAndUpdate(vendorId, {
      $inc: { 'stats.remindersSent': 1 },
      lastReminderAt: new Date(),
    });
    sent += 1;
  }
  return sent;
}
