import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, ChevronRight, Home, LogOut } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatPrice, FALLBACK_IMG, listingTypeLabel } from '../lib/format';

const STATUS_LABELS = {
  pending: 'Awaiting lister',
  new: 'Awaiting lister',
  contacted: 'Awaiting lister',
  accepted: 'Accepted',
  viewing_scheduled: 'Accepted',
  declined: 'Declined',
  completed: 'Completed',
  closed: 'Completed',
  cancelled: 'Cancelled',
};

function formatWhen(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function Account() {
  const { user, logout } = useAuth();
  const [inquiries, setInquiries] = useState(null);

  useEffect(() => {
    api('/inquiries/mine', { params: { limit: 50 } })
      .then((d) => setInquiries(d.inquiries || []))
      .catch(() => setInquiries([]));
  }, []);

  const isLister = user?.role === 'vendor' || user?.vendorProfile?.status === 'approved';

  return (
    <div className="container account">
      <aside className="account-side card">
        <div className="avatar">{user.name[0]}</div>
        <strong>{user.name}</strong>
        <span className="muted small">{user.email}</span>
        {isLister && (
          <Link to="/seller" className="btn btn-primary btn-sm btn-block">
            <Home size={15} /> Lister hub
          </Link>
        )}
        {!isLister && (
          <Link to="/sell" className="btn btn-outline btn-sm btn-block">
            <Home size={15} /> List a property
          </Link>
        )}
        <button className="btn btn-outline btn-sm btn-block" onClick={logout}>
          <LogOut size={15} /> Sign out
        </button>
      </aside>

      <section className="account-main">
        <h1>My viewings</h1>
        {inquiries === null ? (
          <div className="skeleton block" />
        ) : inquiries.length === 0 ? (
          <div className="empty card">
            <CalendarCheck size={44} strokeWidth={1.3} />
            <h3>No viewing requests yet</h3>
            <p className="muted">When you book a viewing on a property, it will show up here.</p>
            <Link to="/shop" className="btn btn-primary">Browse properties</Link>
          </div>
        ) : (
          <div className="order-list">
            {inquiries.map((inq) => {
              const status = inq.status === 'new' || inq.status === 'contacted' ? 'pending' : inq.status;
              return (
                <Link
                  key={inq._id}
                  to={inq.product?.slug ? `/p/${inq.product.slug}` : '/shop'}
                  className="order-row card"
                >
                  <div className="order-thumbs">
                    <img src={inq.product?.images?.[0] || FALLBACK_IMG} alt="" />
                  </div>
                  <div className="order-row-info">
                    <strong>{inq.product?.name || 'Property'}</strong>
                    <span className="muted small">
                      {formatWhen(inq.preferredViewingAt)}
                      {inq.product?.listingType ? ` · ${listingTypeLabel(inq.product)}` : ''}
                      {inq.product?.price != null ? ` · ${formatPrice(inq.product.price, inq.product)}` : ''}
                      {` · Requested ${formatDate(inq.createdAt)}`}
                    </span>
                  </div>
                  <span className={`status status-${status}`}>{STATUS_LABELS[status] || status}</span>
                  <ChevronRight size={18} className="muted" />
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
