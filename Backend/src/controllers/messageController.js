import Message from '../models/Message.js';
import Order from '../models/Order.js';
import { ApiError } from '../utils/ApiError.js';

async function loadOrderForChat(req) {
  const order = await Order.findById(req.params.orderId);
  if (!order) throw ApiError.notFound('Order not found');
  const isCustomer = String(order.customer) === String(req.user._id);
  const isAdmin = req.user.role === 'admin';
  const isVendor =
    req.user.role === 'vendor' &&
    req.user.vendorProfile &&
    order.vendors.some((v) => String(v) === String(req.user.vendorProfile));
  if (!isCustomer && !isAdmin && !isVendor) throw ApiError.forbidden('Not allowed to view this chat');
  return { order, isCustomer, isAdmin, isVendor };
}

export async function listMessages(req, res) {
  const { order } = await loadOrderForChat(req);
  const messages = await Message.find({ order: order._id })
    .populate('sender', 'name role')
    .sort({ createdAt: 1 })
    .limit(200);
  await Message.updateMany(
    { order: order._id, readBy: { $ne: req.user._id } },
    { $addToSet: { readBy: req.user._id } }
  );
  res.json({
    messages,
    shareCustomerContact: order.shareCustomerContact,
    maskedPhone: order.maskedPhone,
    hub: order.hub,
  });
}

export async function postMessage(req, res) {
  const { order, isCustomer, isAdmin, isVendor } = await loadOrderForChat(req);
  const body = String(req.body.body || '').trim();
  if (!body) throw ApiError.badRequest('Message cannot be empty');

  const senderRole = isAdmin ? 'admin' : isVendor ? 'vendor' : 'customer';
  const message = await Message.create({
    order: order._id,
    vendor: order.primaryVendor,
    sender: req.user._id,
    senderRole,
    body,
    readBy: [req.user._id],
  });
  await message.populate('sender', 'name role');
  res.status(201).json({ message });
}
