import Conversation from '../models/Conversation.js';
import ChatMessage from '../models/ChatMessage.js';
import Product from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';
import { getIo } from '../realtime/io.js';
import { isOnline } from '../realtime/presence.js';

const POPULATE = [
  { path: 'buyer', select: 'name email' },
  { path: 'lister', select: 'name email' },
  { path: 'vendor', select: 'shopName slug logo badge' },
  { path: 'product', select: 'name slug images price listingType' },
];

export function otherPartyId(conversation, userId) {
  const uid = String(userId);
  return String(conversation.buyer) === uid || String(conversation.buyer?._id) === uid
    ? conversation.lister
    : conversation.buyer;
}

export function isParticipant(conversation, userId) {
  const uid = String(userId);
  return [conversation.buyer, conversation.lister].some((p) => String(p?._id || p) === uid);
}

export async function loadConversationForUser(conversationId, userId) {
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw ApiError.notFound('Conversation not found');
  if (!isParticipant(conversation, userId)) throw ApiError.forbidden('Not in this chat');
  return conversation;
}

export async function startConversation(user, { productId, product }) {
  const pid = productId || product;
  if (!pid) throw ApiError.badRequest('product is required');
  const listing = await Product.findById(pid).populate('vendor');
  if (!listing || listing.status !== 'active') throw ApiError.notFound('Listing not found');
  if (!listing.vendor) throw ApiError.badRequest('This listing has no lister');
  const listerUserId = listing.vendor.user;
  if (!listerUserId) throw ApiError.badRequest('Lister account missing');
  if (String(listerUserId) === String(user._id)) {
    throw ApiError.badRequest('You cannot message your own listing');
  }

  const query = { buyer: user._id, lister: listerUserId, product: listing._id };
  let conversation = await Conversation.findOne(query);
  if (!conversation) {
    try {
      conversation = await Conversation.create({
        ...query,
        vendor: listing.vendor._id,
        lastMessageAt: new Date(),
      });
    } catch (e) {
      if (e.code !== 11000) throw e;
      conversation = await Conversation.findOne(query);
    }
  }
  return Conversation.findById(conversation._id).populate(POPULATE);
}

export async function listConversations(userId) {
  return Conversation.find({ $or: [{ buyer: userId }, { lister: userId }] })
    .populate(POPULATE)
    .sort({ lastMessageAt: -1 })
    .limit(100);
}

export async function unreadCount(userId) {
  const rows = await Conversation.find({ $or: [{ buyer: userId }, { lister: userId }] })
    .select('buyer lister unreadBuyer unreadLister');
  return rows.reduce((n, c) => {
    const mine = String(c.buyer) === String(userId) ? c.unreadBuyer : c.unreadLister;
    return n + (mine || 0);
  }, 0);
}

function serializeMessage(message) {
  const sender = message.sender;
  return {
    _id: message._id,
    conversation: message.conversation,
    body: message.body,
    clientId: message.clientId || '',
    createdAt: message.createdAt,
    deliveredAt: message.deliveredAt,
    readAt: message.readAt,
    deliveredTo: message.deliveredTo,
    readBy: message.readBy,
    sender: sender?._id
      ? { _id: sender._id, name: sender.name, role: sender.role }
      : { _id: sender },
  };
}

export async function postMessage({ user, conversationId, body, clientId }) {
  const text = String(body || '').trim();
  if (!text) throw ApiError.badRequest('Message cannot be empty');
  if (text.length > 4000) throw ApiError.badRequest('Message is too long');

  const conversation = await loadConversationForUser(conversationId, user._id);

  if (clientId) {
    const dup = await ChatMessage.findOne({ conversation: conversation._id, clientId: String(clientId).slice(0, 64) });
    if (dup) {
      await dup.populate('sender', 'name role');
      return { message: serializeMessage(dup), conversation, duplicate: true };
    }
  }

  const recipient = otherPartyId(conversation, user._id);
  const recipientId = recipient?._id || recipient;
  const deliveredNow = isOnline(recipientId);

  const message = await ChatMessage.create({
    conversation: conversation._id,
    sender: user._id,
    body: text.slice(0, 4000),
    clientId: String(clientId || '').slice(0, 64),
    readBy: [user._id],
    deliveredTo: deliveredNow ? [recipientId] : [],
    deliveredAt: deliveredNow ? new Date() : undefined,
  });

  const isBuyer = String(conversation.buyer) === String(user._id);
  conversation.lastMessage = text.slice(0, 240);
  conversation.lastMessageAt = message.createdAt;
  conversation.lastSender = user._id;
  if (isBuyer) conversation.unreadLister = (conversation.unreadLister || 0) + 1;
  else conversation.unreadBuyer = (conversation.unreadBuyer || 0) + 1;
  await conversation.save();

  await message.populate('sender', 'name role');
  const payload = serializeMessage(message);
  const io = getIo();
  if (io) {
    const packet = { message: payload, conversationId: String(conversation._id) };
    io.to(`user:${recipientId}`).emit('chat:message', packet);
    io.to(`user:${user._id}`).emit('chat:message', packet);
    if (deliveredNow) {
      io.to(`user:${user._id}`).emit('chat:delivered', {
        conversationId: String(conversation._id),
        messageId: String(message._id),
        clientId: message.clientId,
        at: message.deliveredAt,
      });
    }
  }
  return { message: payload, conversation, duplicate: false };
}

export async function markRead(user, conversationId) {
  const conversation = await loadConversationForUser(conversationId, user._id);
  const isBuyer = String(conversation.buyer) === String(user._id);
  if (isBuyer) conversation.unreadBuyer = 0;
  else conversation.unreadLister = 0;
  await conversation.save();

  const now = new Date();
  await ChatMessage.updateMany(
    { conversation: conversation._id, sender: { $ne: user._id }, readBy: { $ne: user._id } },
    { $addToSet: { readBy: user._id }, $set: { readAt: now } }
  );

  const io = getIo();
  const other = otherPartyId(conversation, user._id);
  if (io) {
    io.to(`conversation:${conversation._id}`).emit('chat:read', {
      conversationId: String(conversation._id),
      readerId: String(user._id),
      at: now,
    });
    io.to(`user:${other?._id || other}`).emit('chat:read', {
      conversationId: String(conversation._id),
      readerId: String(user._id),
      at: now,
    });
  }
  return conversation;
}

export async function markDelivered(userId, messageId) {
  const message = await ChatMessage.findById(messageId);
  if (!message) return null;
  if (String(message.sender) === String(userId)) return message;
  const already = (message.deliveredTo || []).some((id) => String(id) === String(userId));
  if (!already) {
    message.deliveredTo.push(userId);
    message.deliveredAt = message.deliveredAt || new Date();
    await message.save();
    const io = getIo();
    if (io) {
      io.to(`user:${message.sender}`).emit('chat:delivered', {
        conversationId: String(message.conversation),
        messageId: String(message._id),
        clientId: message.clientId,
        at: message.deliveredAt,
      });
    }
  }
  return message;
}

export { POPULATE, serializeMessage };
