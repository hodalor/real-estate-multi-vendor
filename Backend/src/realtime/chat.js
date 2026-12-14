import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { setIo } from './io.js';
import { addPresence, removePresence, isOnline } from './presence.js';
import { loadConversationForUser, postMessage, markRead, markDelivered, otherPartyId } from '../services/chatService.js';

async function authSocket(socket) {
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  if (!token) throw new Error('Missing token');
  const payload = jwt.verify(token, env.jwtSecret);
  const user = await User.findById(payload.id).select('name email role isActive');
  if (!user || !user.isActive) throw new Error('Invalid user');
  return user;
}

export function attachChat(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientOrigins.length ? env.clientOrigins : true,
      credentials: true,
    },
    pingInterval: 12000,
    pingTimeout: 8000,
    maxHttpBufferSize: 1e6,
  });
  setIo(io);

  io.use(async (socket, next) => {
    try {
      socket.user = await authSocket(socket);
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    const uid = String(user._id);
    socket.join(`user:${uid}`);
    const count = addPresence(uid, socket.id);
    if (count === 1) {
      io.emit('presence:update', { userId: uid, online: true });
    }

    socket.emit('chat:ready', { userId: uid, serverTime: new Date().toISOString() });

    socket.on('chat:join', async (conversationId, ack) => {
      try {
        const conversation = await loadConversationForUser(conversationId, user._id);
        socket.join(`conversation:${conversation._id}`);
        await markRead(user, conversation._id);
        if (typeof ack === 'function') ack({ ok: true });
      } catch (e) {
        if (typeof ack === 'function') ack({ ok: false, error: e.message });
      }
    });

    socket.on('chat:leave', (conversationId) => {
      if (conversationId) socket.leave(`conversation:${conversationId}`);
    });

    socket.on('chat:send', async (payload = {}, ack) => {
      try {
        const { message, duplicate } = await postMessage({
          user,
          conversationId: payload.conversationId,
          body: payload.body,
          clientId: payload.clientId,
        });
        if (typeof ack === 'function') ack({ ok: true, message, duplicate });
      } catch (e) {
        if (typeof ack === 'function') ack({ ok: false, error: e.message || 'Send failed' });
      }
    });

    socket.on('chat:delivered', async (payload = {}) => {
      if (payload.messageId) await markDelivered(user._id, payload.messageId);
    });

    socket.on('chat:read', async (conversationId) => {
      try {
        await markRead(user, conversationId);
      } catch {
        /* ignore */
      }
    });

    socket.on('chat:typing', async (payload = {}) => {
      try {
        const conversation = await loadConversationForUser(payload.conversationId, user._id);
        const other = otherPartyId(conversation, user._id);
        io.to(`user:${other?._id || other}`).emit('chat:typing', {
          conversationId: String(conversation._id),
          userId: uid,
          typing: Boolean(payload.typing),
        });
      } catch {
        /* ignore */
      }
    });

    socket.on('presence:probe', (userIds = [], ack) => {
      const list = (Array.isArray(userIds) ? userIds : []).map(String);
      const online = Object.fromEntries(list.map((id) => [id, isOnline(id)]));
      if (typeof ack === 'function') ack(online);
    });

    socket.on('disconnect', () => {
      const { userId, wentOffline } = removePresence(socket.id);
      if (wentOffline && userId) {
        io.emit('presence:update', { userId, online: false });
      }
    });
  });

  return io;
}
