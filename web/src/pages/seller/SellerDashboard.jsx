import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { formatPrice } from '../../lib/format';

export default function SellerDashboard() {
  const [data, setData] = useState(null);
  const [viewings, setViewings] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api('/vendor/dashboard', { params: { days: 30 } }),
      api('/vendor/inquiries', { params: { limit: 8, status: 'pending' } }).catch(() => ({ inquiries: [] })),
    ])
      .then(([dash, inq]) => {
        setData(dash);
        setViewings(inq.inquiries || []);
      })
      .catch((e) => setError(e.message || 'Could not load dashboard'));
  }, []);

  if (error) {
    return (
      <div className="alert">
        {error}
        <div style={{ marginTop: 12 }}>
          <Link className="btn btn-primary btn-sm" to="/seller/products">Go to listings</Link>
        </div>
      </div>
    );
  }
  if (!data) return <div className="skeleton block" />;

  const s = data.summary || {};

  return (
    <div>
      <h1>{data.vendor?.shopName || 'Lister hub'}</h1>
      <p className="muted">
        Badge: {data.vendor?.badge || 'none'} · Status: {data.vendor?.status || '—'}
      </p>
      <div className="seller-stats">
        <div className="card"><span>Listings</span><strong>{s.products ?? 0}</strong></div>
        <div className="card"><span>Pending viewings</span><strong>{viewings.length}</strong></div>
        <div className="card"><span>Available balance</span><strong>{formatPrice(s.availableBalance || 0)}</strong></div>
      </div>

      <div className="seller-quick">
        <Link className="btn btn-primary" to="/seller/products">Add listing</Link>
        <Link className="btn btn-outline" to="/seller/viewings">Viewing requests</Link>
        <Link className="btn btn-outline" to="/seller/profile">Profile &amp; KYC</Link>
      </div>

      <h3>Pending viewings</h3>
      <div className="order-list">
        {viewings.length === 0 && <p className="muted">No pending viewing requests.</p>}
        {viewings.map((inq) => (
          <Link key={inq._id} to="/seller/viewings" className="order-row card">
            <strong>{inq.product?.name || 'Listing'}</strong>
            <span className="muted small">
              {inq.preferredViewingAt
                ? new Date(inq.preferredViewingAt).toLocaleString('en-GB', {
                  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
                })
                : '—'}
            </span>
            <span className={`status status-${inq.status}`}>{inq.status}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
