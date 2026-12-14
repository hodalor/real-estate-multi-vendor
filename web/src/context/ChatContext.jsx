import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, tokenStore } from '../lib/api';
import { resolveSocketUrl } from '../lib/socketUrl';
import { useAuth } from './AuthContext';

const ChatContext = createContext(null);

export function ChatProvider({ children }) {
  const { user } = useAuth();
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [unread, setUnread] = useState(0);
  const [online, setOnline] = useState({});
  const listeners = useRef(new Set());

  const notify = useCallback((event, payload) => {
    listeners.current.forEach((fn) => {
      try { fn(event, payload); } catch { /* ignore */ }
    });
  }, []);

  const subscribe = useCallback((fn) => {
    listeners.current.add(fn);
    return () => listeners.current.delete(fn);
  }, []);

  useEffect(() => {
    if (!user?._id) {
      setUnread(0);
      setConnected(false);
      setOnline({});
      socketRef.current?.disconnect();
      socketRef.current = null;
      return undefined;
    }

    const uid = String(user._id);
    api('/chats/unread').then((d) => setUnread(d.count || 0)).catch(() => {});

    const socket = io(resolveSocketUrl(), {
      auth: { token: tokenStore.get() },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 400,
      reconnectionDelayMax: 4000,
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('chat:message', (payload) => {
      const mine = String(payload?.message?.sender?._id) === uid;
      if (!mine) {
        setUnread((n) => n + 1);
        if (payload?.message?._id) socket.emit('chat:delivered', { messageId: payload.message._id });
      }
      notify('chat:message', payload);
    });
    socket.on('chat:delivered', (payload) => notify('chat:delivered', payload));
    socket.on('chat:read', (payload) => notify('chat:read', payload));
    socket.on('chat:typing', (payload) => notify('chat:typing', payload));
    socket.on('presence:update', ({ userId, online: on }) => {
      setOnline((prev) => ({ ...prev, [userId]: on }));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user?._id, notify]);

  const join = useCallback((conversationId) => {
    socketRef.current?.emit('chat:join', conversationId);
  }, []);

  const leave = useCallback((conversationId) => {
    socketRef.current?.emit('chat:leave', conversationId);
  }, []);

  const send = useCallback((conversationId, body, clientId) => {
    const socket = socketRef.current;
    return new Promise((resolve, reject) => {
      if (!socket?.connected) {
        api(`/chats/${conversationId}/messages`, { method: 'POST', body: { body, clientId } })
          .then((d) => resolve(d.message))
          .catch(reject);
        return;
      }
      const t = setTimeout(() => {
        api(`/chats/${conversationId}/messages`, { method: 'POST', body: { body, clientId } })
          .then((d) => resolve(d.message))
          .catch(reject);
      }, 2500);
      socket.emit('chat:send', { conversationId, body, clientId }, (ack) => {
        clearTimeout(t);
        if (ack?.ok) resolve(ack.message);
        else reject(new Error(ack?.error || 'Send failed'));
      });
    });
  }, []);

  const typing = useCallback((conversationId, isTyping) => {
    socketRef.current?.emit('chat:typing', { conversationId, typing: isTyping });
  }, []);

  const markRead = useCallback((conversationId) => {
    socketRef.current?.emit('chat:read', conversationId);
    api(`/chats/${conversationId}/read`, { method: 'POST' }).catch(() => {});
  }, []);

  const probe = useCallback((userIds) => {
    const socket = socketRef.current;
    if (!socket?.connected || !userIds?.length) return;
    socket.emit('presence:probe', userIds, (map) => {
      if (map) setOnline((prev) => ({ ...prev, ...map }));
    });
  }, []);

  const clearUnreadDelta = useCallback((n = 1) => {
    setUnread((v) => Math.max(0, v - n));
  }, []);

  const refreshUnread = useCallback(() => {
    if (!user) return;
    api('/chats/unread').then((d) => setUnread(d.count || 0)).catch(() => {});
  }, [user]);

  const value = useMemo(
    () => ({
      connected,
      unread,
      online,
      subscribe,
      join,
      leave,
      send,
      typing,
      markRead,
      probe,
      clearUnreadDelta,
      refreshUnread,
      isOnline: (id) => Boolean(online[String(id)]),
    }),
    [connected, unread, online, subscribe, join, leave, send, typing, markRead, probe, clearUnreadDelta, refreshUnread]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
}
