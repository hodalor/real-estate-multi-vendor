import ChatMessage from '../models/ChatMessage.js';
import {
  startConversation,
  listConversations,
  unreadCount,
  loadConversationForUser,
  postMessage,
  markRead,
  POPULATE,
} from '../services/chatService.js';
import Conversation from '../models/Conversation.js';
import { isOnline } from '../realtime/presence.js';

function withPresence(conversation, me) {
  const other = String(conversation.buyer?._id || conversation.buyer) === String(me)
    ? conversation.lister
    : conversation.buyer;
  const otherId = String(other?._id || other);
  const unread = String(conversation.buyer?._id || conversation.buyer) === String(me)
    ? conversation.unreadBuyer
    : conversation.unreadLister;
  return {
    ...conversation.toObject?.() || conversation,
    unread,
    otherOnline: isOnline(otherId),
  };
}

export async function createOrOpen(req, res) {
  const conversation = await startConversation(req.user, req.body);
  res.status(201).json({ conversation: withPresence(conversation, req.user._id) });
}

export async function myConversations(req, res) {
  const conversations = await listConversations(req.user._id);
  res.json({ conversations: conversations.map((c) => withPresence(c, req.user._id)) });
}

export async function getUnread(req, res) {
  const count = await unreadCount(req.user._id);
  res.json({ count });
}

export async function getConversation(req, res) {
  const conversation = await loadConversationForUser(req.params.id, req.user._id);
  await conversation.populate(POPULATE);
  res.json({ conversation: withPresence(conversation, req.user._id) });
}

export async function listChatMessages(req, res) {
  await loadConversationForUser(req.params.id, req.user._id);
  const limit = Math.min(Number(req.query.limit) || 50, 100);
  const filter = { conversation: req.params.id };
  if (req.query.before) filter.createdAt = { $lt: new Date(req.query.before) };
  const messages = await ChatMessage.find(filter)
    .populate('sender', 'name role')
    .sort({ createdAt: -1 })
    .limit(limit);
  res.json({ messages: messages.reverse() });
}

export async function sendChatMessage(req, res) {
  const { message, conversation } = await postMessage({
    user: req.user,
    conversationId: req.params.id,
    body: req.body.body,
    clientId: req.body.clientId,
  });
  const full = await Conversation.findById(conversation._id).populate(POPULATE);
  res.status(201).json({ message, conversation: withPresence(full, req.user._id) });
}

export async function readChat(req, res) {
  await markRead(req.user, req.params.id);
  res.json({ ok: true });
}
