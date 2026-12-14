import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CalendarCheck, ChevronRight, Home, LogOut, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatPrice, FALLBACK_IMG, listingTypeLabel } from '../lib/format';
import { listingPath, listingsPath } from '../lib/paths';
import { isApprovedLister, isPendingLister } from '../lib/lister';

const STATUS_LABELS = {
  pending: 'Awaiting lister',
  new: 'Awaiting lister',
  contacted: 'Awaiting lister',
  proposed: 'New time proposed',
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
  const [tab, setTab] = useState('viewings');
  const [inquiries, setInquiries] = useState(null);
  const [searches, setSearches] = useState(null);
  const [busy, setBusy] = useState('');

  const loadInquiries = () =>
    api('/inquiries/mine', { params: { limit: 50 } })
      .then((d) => setInquiries(d.inquiries || []))
      .catch(() => setInquiries([]));

  const loadSearches = () =>
    api('/saved-searches')
      .then((d) => setSearches(d.searches || []))
      .catch(() => setSearches([]));

  useEffect(() => {
    loadInquiries();
    loadSearches();
  }, []);

  const respond = async (id, decision) => {
    setBusy(id);
    try {
      await api(`/inquiries/${id}`, { method: 'PATCH', body: { decision } });
      await loadInquiries();
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy('');
    }
  };

  const isLister = isApprovedLister(user);
  const pendingLister = isPendingLister(user);

  return (
    <div className="container account">
      <aside className="account-side card">
        <div className="avatar">{user.name[0]}</div>
        <strong>{user.name}</strong>
        <span className="muted small">{user.email}</span>
        <Link to="/inbox" className="btn btn-outline btn-sm btn-block">
          Messages
        </Link>
        {isLister && (
          <Link to="/seller" className="btn btn-primary btn-sm btn-block">
            <Home size={15} /> Lister hub
          </Link>
        )}
        {pendingLister && (
          <Link to="/sell" className="btn btn-outline btn-sm btn-block">
            <Home size={15} /> Listing application pending
          </Link>
        )}
        {!isLister && !pendingLister && (
          <Link to="/sell" className="btn btn-outline btn-sm btn-block">
            <Home size={15} /> Become a lister
          </Link>
        )}
        <button className="btn btn-outline btn-sm btn-block" onClick={logout}>
          <LogOut size={15} /> Sign out
        </button>
      </aside>

      <section className="account-main">
        <div className="chips" style={{ marginBottom: 16 }}>
          <button type="button" className={`chip ${tab === 'viewings' ? 'active' : ''}`} onClick={() => setTab('viewings')}>
            My viewings
          </button>
          <button type="button" className={`chip ${tab === 'alerts' ? 'active' : ''}`} onClick={() => setTab('alerts')}>
            Saved searches
          </button>
        </div>

        {tab === 'alerts' ? (
          <>
            <h1>Saved searches</h1>
            <p className="muted small">We email you when a new listing matches. Manage them here.</p>
            {searches === null ? (
              <div className="skeleton block" />
            ) : searches.length === 0 ? (
              <div className="empty card">
                <Bell size={44} strokeWidth={1.3} />
                <h3>No saved searches</h3>
                <p className="muted">Filter listings and tap Save search.</p>
                <Link to={listingsPath} className="btn btn-primary">Browse listings</Link>
              </div>
            ) : (
              <div className="order-list">
                {searches.map((s) => (
                  <div key={s._id} className="order-row card">
                    <div className="order-row-info">
                      <strong>{s.name || 'Saved search'}</strong>
                      <span className="muted small">
                        {[s.query?.region, s.query?.city, s.query?.listingType, s.query?.q].filter(Boolean).join(' · ') || 'All listings'}
                        {s.emailAlerts ? ' · Email alerts on' : ' · Alerts off'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={async () => {
                        await api(`/saved-searches/${s._id}`, { method: 'DELETE' });
                        loadSearches();
                      }}
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <h1>My viewings</h1>
            {inquiries === null ? (
              <div className="skeleton block" />
            ) : inquiries.length === 0 ? (
              <div className="empty card">
                <CalendarCheck size={44} strokeWidth={1.3} />
                <h3>No viewing requests yet</h3>
                <p className="muted">When you book a viewing on a property, it will show up here.</p>
                <Link to={listingsPath} className="btn btn-primary">Browse listings</Link>
              </div>
            ) : (
              <div className="order-list">
                {inquiries.map((inq) => {
                  const status = inq.status === 'new' || inq.status === 'contacted' ? 'pending' : inq.status;
                  return (
                    <div key={inq._id} className="order-row card seller-order">
                      <Link to={inq.product?.slug ? listingPath(inq.product.slug) : listingsPath} className="order-thumbs">
                        <img src={inq.product?.images?.[0] || FALLBACK_IMG} alt="" />
                      </Link>
                      <div className="order-row-info">
                        <strong>{inq.product?.name || 'Property'}</strong>
                        <span className="muted small">
                          Requested {formatWhen(inq.preferredViewingAt)}
                          {inq.product?.listingType ? ` · ${listingTypeLabel(inq.product)}` : ''}
                          {inq.product?.price != null ? ` · ${formatPrice(inq.product.price, inq.product)}` : ''}
                          {` · ${formatDate(inq.createdAt)}`}
                        </span>
                        {inq.proposedViewingAt && (
                          <p style={{ marginTop: 6 }}>
                            Lister proposed: <strong>{formatWhen(inq.proposedViewingAt)}</strong>
                          </p>
                        )}
                        {inq.vendorNote && <p className="muted small">{inq.vendorNote}</p>}
                      </div>
                      <span className={`status status-${status}`}>{STATUS_LABELS[status] || status}</span>
                      <div className="seller-order-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {status === 'proposed' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busy === inq._id}
                            onClick={() => respond(inq._id, 'accept_proposal')}
                          >
                            Accept new time
                          </button>
                        )}
                        {['pending', 'proposed', 'accepted'].includes(status) && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={busy === inq._id}
                            onClick={() => respond(inq._id, 'cancel')}
                          >
                            Cancel
                          </button>
                        )}
                        <Link to={inq.product?.slug ? listingPath(inq.product.slug) : listingsPath} className="btn btn-outline btn-sm">
                          <ChevronRight size={16} />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
