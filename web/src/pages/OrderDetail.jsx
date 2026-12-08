import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ChevronLeft, MapPin, MessageCircle } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatPrice, ORDER_STATUS_LABELS, PAYMENT_LABELS, FALLBACK_IMG } from '../lib/format';

const FLOW = ['pending', 'confirmed', 'processing', 'ready_for_pickup', 'at_hub', 'shipped', 'delivered', 'receipt_confirmed'];

export default function OrderDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const [order, setOrder] = useState(null);
  const [siblings, setSiblings] = useState([]);
  const [messages, setMessages] = useState([]);
  const [chatBody, setChatBody] = useState('');
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [paying, setPaying] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const load = () =>
    api(`/orders/${id}`).then((d) => {
      setOrder(d.order);
      setSiblings(d.siblings || []);
    });

  const loadChat = () =>
    api(`/orders/${id}/messages`).then((d) => setMessages(d.messages || [])).catch(() => {});

  useEffect(() => {
    load().catch((e) => setError(e.message));
    loadChat();
  }, [id]);

  const cancel = async () => {
    if (!confirm('Cancel this order?')) return;
    setCancelling(true);
    try {
      const d = await api(`/orders/${id}/cancel`, { method: 'POST', body: {} });
      setOrder(d.order);
    } catch (e) {
      alert(e.message);
    } finally {
      setCancelling(false);
    }
  };

  const payNow = async () => {
    setPaying(true);
    try {
      const d = await api(`/orders/${id}/pay`, { method: 'POST', body: {} });
      if (d.payment?.authorizationUrl) window.location.assign(d.payment.authorizationUrl);
      else setOrder(d.order);
    } catch (e) {
      alert(e.message);
      setPaying(false);
    }
  };

  const confirmReceipt = async () => {
    if (!confirm('Confirm you received the goods in good condition? This releases the seller’s payment.')) return;
    setConfirming(true);
    try {
      const d = await api(`/orders/${id}/confirm-receipt`, { method: 'POST', body: {} });
      setOrder(d.order);
    } catch (e) {
      alert(e.message);
    } finally {
      setConfirming(false);
    }
  };

  const sendChat = async (e) => {
    e.preventDefault();
    if (!chatBody.trim()) return;
    try {
      const d = await api(`/orders/${id}/messages`, { method: 'POST', body: { body: chatBody.trim() } });
      setMessages((m) => [...m, d.message]);
      setChatBody('');
    } catch (err) {
      alert(err.message);
    }
  };

  const openDispute = async () => {
    const reason = prompt('Why are you opening a dispute?');
    if (!reason) return;
    const details = prompt('More details (optional)') || '';
    try {
      const d = await api(`/orders/${id}/disputes`, { method: 'POST', body: { reason, details } });
      setOrder(d.order);
      alert('Dispute opened. An admin will review.');
    } catch (e) {
      alert(e.message);
    }
  };

  const openReturn = async () => {
    const reason = prompt('Why are you returning this order?');
    if (!reason) return;
    const details = prompt('More details (optional)') || '';
    try {
      await api(`/orders/${id}/returns`, { method: 'POST', body: { reason, details } });
      alert('Return request submitted. We’ll review and process a refund if approved.');
    } catch (e) {
      alert(e.message);
    }
  };

  if (error) return <div className="container empty"><h3>{error}</h3><Link to="/account" className="btn btn-primary">My orders</Link></div>;
  if (!order) return <div className="container"><div className="skeleton block" /></div>;

  const step = FLOW.indexOf(order.status);
  const a = order.shippingAddress;
  const awaiting = order.status === 'awaiting_payment';
  const payAmount = order.groupTotal || order.total;

  return (
    <div className="container order-detail">
      {params.get('placed') && !awaiting && (
        <div className="success-banner">
          <CheckCircle2 size={28} />
          <div>
            <h2>Thank you! Your order has been placed.</h2>
            <p>
              Order <strong>{order.orderNumber}</strong>
              {order.groupNumber ? ` · group ${order.groupNumber}` : ''}.
              {!order.shareCustomerContact && ' Seller contact is masked — use in-app chat.'}
            </p>
          </div>
        </div>
      )}
      {awaiting && (
        <div className="alert" style={{ background: '#fff6e5', color: '#b4610a', borderColor: '#ffe0a8' }}>
          Waiting for payment of {formatPrice(payAmount)}. Stock is held for a limited time.
        </div>
      )}

      <Link to="/account" className="link-btn"><ChevronLeft size={16} /> All orders</Link>
      <div className="order-head">
        <div>
          <h1>Order {order.orderNumber}</h1>
          <p className="muted">
            Placed {formatDate(order.createdAt)}
            {order.primaryVendor?.shopName ? ` · ${order.primaryVendor.shopName}` : ''}
          </p>
        </div>
        <span className={`status status-${order.status}`}>{ORDER_STATUS_LABELS[order.status] || order.status}</span>
      </div>

      {siblings.length > 1 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Split checkout ({order.groupNumber})</h3>
          <p className="muted small">Your cart had multiple sellers — each fulfils separately.</p>
          <div className="order-list">
            {siblings.map((s) => (
              <Link key={s._id} to={`/orders/${s._id}`} className="order-row">
                <strong>{s.orderNumber}</strong>
                <span>{s.primaryVendor?.shopName || 'Seller'}</span>
                <span className={`status status-${s.status}`}>{ORDER_STATUS_LABELS[s.status] || s.status}</span>
                <strong>{formatPrice(s.total)}</strong>
              </Link>
            ))}
          </div>
        </div>
      )}

      {!['cancelled', 'awaiting_payment', 'disputed'].includes(order.status) && (
        <div className="tracker card">
          {FLOW.map((s, i) => (
            <div key={s} className={`tracker-step ${i <= step ? 'done' : ''} ${i === step ? 'current' : ''}`}>
              <span className="tracker-dot">{i < step ? '✓' : i + 1}</span>
              <span>{ORDER_STATUS_LABELS[s]}</span>
            </div>
          ))}
        </div>
      )}

      <div className="order-grid">
        <section className="card">
          <h3>Items</h3>
          {order.items.map((i, idx) => (
            <div key={i.combo || i.product || idx} className="summary-item">
              <span className="thumb"><img src={i.image || FALLBACK_IMG} alt="" /><b>{i.quantity}</b></span>
              <span className="name">{i.name}</span>
              <span>{formatPrice(i.price * i.quantity)}</span>
            </div>
          ))}
          <div className="row"><span>Subtotal</span><span>{formatPrice(order.subtotal)}</span></div>
          <div className="row"><span>Delivery</span><span>{order.deliveryFee ? formatPrice(order.deliveryFee) : 'Free'}</span></div>
          <div className="row total"><span>Total</span><span>{formatPrice(order.total)}</span></div>
          {order.groupTotal > order.total && (
            <div className="row"><span>Checkout group total</span><span>{formatPrice(order.groupTotal)}</span></div>
          )}

          <h3 style={{ marginTop: 24 }}><MessageCircle size={17} /> Order chat</h3>
          {!order.shareCustomerContact && (
            <p className="muted small">Phone is masked for this order. Message the seller here.</p>
          )}
          <div className="chat-thread">
            {messages.map((m) => (
              <div key={m._id} className={`chat-bubble role-${m.senderRole}`}>
                <strong>{m.sender?.name || m.senderRole}</strong>
                <p>{m.body}</p>
                <span className="muted small">{formatDate(m.createdAt)}</span>
              </div>
            ))}
            {!messages.length && <p className="muted small">No messages yet.</p>}
          </div>
          <form className="chat-compose" onSubmit={sendChat}>
            <input value={chatBody} onChange={(e) => setChatBody(e.target.value)} placeholder="Write a message…" />
            <button className="btn btn-primary" type="submit">Send</button>
          </form>
        </section>

        <aside className="stack">
          <section className="card">
            <h3><MapPin size={17} /> Delivery address</h3>
            <p>
              <strong>{a.fullName}</strong><br />
              {a.street}<br />
              {a.city}, {a.region}<br />
              {a.landmark && <>{a.landmark}<br /></>}
              {a.phone}
            </p>
            {order.hub?.name && (
              <p className="muted small">Hub fulfilment via {order.hub.name} ({order.hub.city})</p>
            )}
          </section>
          <section className="card">
            <h3>Payment</h3>
            <p>{PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod}</p>
            <span className={`status status-${order.paymentStatus}`}>{order.paymentStatus}</span>
          </section>
          {awaiting && (
            <button className="btn btn-primary btn-block" onClick={payNow} disabled={paying}>
              {paying ? 'Opening Paystack…' : `Pay ${formatPrice(payAmount)}`}
            </button>
          )}
          {order.status === 'delivered' && (
            <button className="btn btn-primary btn-block" onClick={confirmReceipt} disabled={confirming}>
              {confirming ? 'Confirming…' : 'Confirm receipt'}
            </button>
          )}
          {order.tracking?.trackingNumber && (
            <section className="card pad">
              <h3>Tracking</h3>
              <p>{order.tracking.carrier || 'Carrier'} · {order.tracking.trackingNumber}</p>
              {order.tracking.trackingUrl && (
                <a href={order.tracking.trackingUrl} target="_blank" rel="noreferrer" className="link-arrow">Track shipment</a>
              )}
            </section>
          )}
          {['shipped', 'delivered', 'at_hub', 'receipt_confirmed'].includes(order.status) && order.disputeStatus === 'none' && (
            <button className="btn btn-outline btn-block" onClick={openDispute}>Open dispute</button>
          )}
          {['delivered', 'receipt_confirmed', 'shipped'].includes(order.status) && (
            <button className="btn btn-outline btn-block" onClick={openReturn}>Request return / refund</button>
          )}
          {['awaiting_payment', 'pending', 'confirmed'].includes(order.status) && (
            <button className="btn btn-outline btn-block danger" onClick={cancel} disabled={cancelling}>
              {cancelling ? 'Cancelling…' : 'Cancel order'}
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
