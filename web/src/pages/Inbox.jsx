import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, CheckCheck, MessageCircle, Send } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { FALLBACK_IMG, formatPrice, listingTypeLabel } from '../lib/format';
import { listingPath } from '../lib/paths';

function otherUser(conversation, me) {
  if (!conversation) return null;
  return String(conversation.buyer?._id) === String(me)
    ? { ...conversation.lister, label: conversation.vendor?.shopName || conversation.lister?.name }
    : { ...conversation.buyer, label: conversation.buyer?.name };
}

function ticks(msg, me) {
  if (String(msg.sender?._id || msg.sender) !== String(me)) return null;
  const read = (msg.readBy || []).some((id) => String(id) !== String(me)) || msg.readAt;
  const delivered = msg.deliveredAt || (msg.deliveredTo || []).length > 0 || read;
  if (read) return <CheckCheck size={14} className="tick read" />;
  if (delivered) return <CheckCheck size={14} className="tick" />;
  return <Check size={14} className="tick" />;
}

export default function Inbox() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const chat = useChat();
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [active, setActive] = useState(null);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const scroller = useRef(null);
  const typingTimer = useRef();

  const loadList = () =>
    api('/chats')
      .then((d) => {
        const rows = d.conversations || [];
        setConversations(rows);
        chat.probe(rows.map((c) => otherUser(c, user._id)?._id).filter(Boolean));
      })
      .catch(() => setConversations([]));

  useEffect(() => { loadList(); }, [user?._id]);

  useEffect(() => {
    if (!id) {
      setActive(null);
      setMessages([]);
      return undefined;
    }
    let cancelled = false;
    Promise.all([
      api(`/chats/${id}`),
      api(`/chats/${id}/messages`, { params: { limit: 80 } }),
    ]).then(([c, m]) => {
      if (cancelled) return;
      setActive(c.conversation);
      setMessages(m.messages || []);
      chat.join(id);
      chat.markRead(id);
      const unread = c.conversation?.unread || 0;
      if (unread) chat.clearUnreadDelta(unread);
      chat.refreshUnread();
    }).catch(() => {
      if (!cancelled) navigate('/inbox', { replace: true });
    });
    return () => {
      cancelled = true;
      chat.leave(id);
    };
  }, [id]);

  useEffect(() => {
    return chat.subscribe((event, payload) => {
      if (event === 'chat:message') {
        const cid = String(payload.conversationId);
        if (cid === String(id)) {
          setMessages((prev) => {
            if (prev.some((m) => m._id === payload.message._id || (payload.message.clientId && m.clientId === payload.message.clientId))) {
              return prev.map((m) => (m.clientId && m.clientId === payload.message.clientId ? payload.message : m));
            }
            return [...prev, payload.message];
          });
          chat.markRead(id);
        }
        loadList();
      }
      if (event === 'chat:delivered' && String(payload.conversationId) === String(id)) {
        setMessages((prev) => prev.map((m) => (
          m._id === payload.messageId || m.clientId === payload.clientId
            ? { ...m, deliveredAt: payload.at, deliveredTo: [...(m.deliveredTo || []), 'x'] }
            : m
        )));
      }
      if (event === 'chat:read' && String(payload.conversationId) === String(id) && String(payload.readerId) !== String(user._id)) {
        setMessages((prev) => prev.map((m) => (
          String(m.sender?._id) === String(user._id) ? { ...m, readAt: payload.at, readBy: [...(m.readBy || []), payload.readerId] } : m
        )));
      }
      if (event === 'chat:typing' && String(payload.conversationId) === String(id) && String(payload.userId) !== String(user._id)) {
        setTyping(Boolean(payload.typing));
      }
    });
  }, [id, user?._id, chat]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages.length, typing]);

  const counterpart = useMemo(() => otherUser(active, user._id), [active, user._id]);
  const counterpartOnline = counterpart?._id ? chat.isOnline(counterpart._id) || active?.otherOnline : false;

  const submit = async (e) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !id || busy) return;
    const clientId = crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    const optimistic = {
      _id: clientId,
      clientId,
      body,
      createdAt: new Date().toISOString(),
      sender: { _id: user._id, name: user.name },
      pending: true,
      readBy: [user._id],
    };
    setMessages((prev) => [...prev, optimistic]);
    setDraft('');
    chat.typing(id, false);
    setBusy(true);
    try {
      const saved = await chat.send(id, body, clientId);
      setMessages((prev) => prev.map((m) => (m.clientId === clientId ? saved : m)));
      loadList();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.clientId !== clientId));
      alert(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onDraft = (value) => {
    setDraft(value);
    if (!id) return;
    chat.typing(id, true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => chat.typing(id, false), 1200);
  };

  return (
    <div className="container inbox">
      <aside className="inbox-list card">
        <div className="inbox-list-head">
          <h1>Messages</h1>
          <span className={`inbox-live ${chat.connected ? 'on' : ''}`}>
            {chat.connected ? 'Live' : 'Connecting…'}
          </span>
        </div>
        {conversations.length === 0 && (
          <p className="muted small" style={{ padding: '0 16px 16px' }}>
            Open a listing and tap Message to start a chat.
          </p>
        )}
        {conversations.map((c) => {
          const o = otherUser(c, user._id);
          const on = o?._id ? chat.isOnline(o._id) || c.otherOnline : false;
          return (
            <button
              key={c._id}
              type="button"
              className={`inbox-row ${id === c._id ? 'active' : ''}`}
              onClick={() => navigate(`/inbox/${c._id}`)}
            >
              <span className={`inbox-avatar ${on ? 'online' : ''}`}>{(o?.label || '?')[0]}</span>
              <span className="inbox-row-body">
                <strong>{o?.label || 'Chat'}</strong>
                <em>{c.product?.name || c.lastMessage}</em>
              </span>
              {c.unread > 0 && <span className="inbox-unread">{c.unread}</span>}
            </button>
          );
        })}
      </aside>

      <section className="inbox-thread card">
        {!id || !active ? (
          <div className="empty">
            <MessageCircle size={40} strokeWidth={1.3} />
            <h3>Your inbox</h3>
            <p className="muted">Messages to listers arrive instantly here.</p>
            <Link to="/listings" className="btn btn-primary">Browse listings</Link>
          </div>
        ) : (
          <>
            <header className="inbox-thread-head">
              <div>
                <strong>
                  {counterpart?.label}
                  <span className={`presence ${counterpartOnline ? 'on' : ''}`}>
                    {counterpartOnline ? 'Active now' : 'Offline'}
                  </span>
                </strong>
                {active.product && (
                  <Link to={listingPath(active.product.slug)} className="muted small">
                    {active.product.name}
                    {active.product.price != null ? ` · ${formatPrice(active.product.price, active.product)}` : ''}
                    {active.product.listingType ? ` · ${listingTypeLabel(active.product)}` : ''}
                  </Link>
                )}
              </div>
              {active.product?.images?.[0] && (
                <Link to={listingPath(active.product.slug)}>
                  <img src={active.product.images[0] || FALLBACK_IMG} alt="" className="inbox-listing-thumb" />
                </Link>
              )}
            </header>
            <div className="inbox-messages" ref={scroller}>
              {messages.map((m) => {
                const mine = String(m.sender?._id) === String(user._id);
                return (
                  <div key={m._id} className={`bubble-row ${mine ? 'mine' : ''}`}>
                    <div className={`bubble ${m.pending ? 'pending' : ''}`}>
                      <p>{m.body}</p>
                      <span className="bubble-meta">
                        {new Date(m.createdAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                        {ticks(m, user._id)}
                      </span>
                    </div>
                  </div>
                );
              })}
              {typing && <div className="bubble-row"><div className="bubble typing">Typing…</div></div>}
            </div>
            <form className="inbox-composer" onSubmit={submit}>
              <input
                value={draft}
                onChange={(e) => onDraft(e.target.value)}
                placeholder="Write a message…"
                maxLength={4000}
                autoComplete="off"
              />
              <button className="btn btn-primary" disabled={!draft.trim() || busy} type="submit">
                <Send size={16} /> Send
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
