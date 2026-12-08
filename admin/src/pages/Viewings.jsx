import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatPrice } from '../lib/api';
import { PageHeader, Status } from '../components/ui';

const FILTERS = [
  ['', 'All'],
  ['pending', 'Pending'],
  ['accepted', 'Accepted'],
  ['declined', 'Declined'],
  ['completed', 'Completed'],
];

function when(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function Viewings() {
  const [status, setStatus] = useState('pending');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    api('/admin/inquiries', { params: { limit: 50, ...(status ? { status } : {}) } })
      .then(setData)
      .catch((e) => setError(e.message));
  }, [status]);

  return (
    <>
      <PageHeader
        title="Viewings"
        subtitle="Appointment requests from buyers. Owners accept or decline in the lister hub."
      />
      {error && <div className="alert">{error}</div>}

      <div className="chips" style={{ marginBottom: 16 }}>
        {FILTERS.map(([v, l]) => (
          <button key={l} type="button" className={`chip ${status === v ? 'active' : ''}`} onClick={() => setStatus(v)}>
            {l}
          </button>
        ))}
      </div>

      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>When</th>
              <th>Property</th>
              <th>Buyer</th>
              <th>Lister</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {(data?.inquiries || []).map((inq) => (
              <tr key={inq._id}>
                <td>
                  <strong>{when(inq.preferredViewingAt)}</strong>
                  <div className="muted small">Booked {when(inq.createdAt)}</div>
                </td>
                <td>
                  <Link to={`/products/${inq.product?._id || inq.product}`} className="strong-link">
                    {inq.product?.name || 'Listing'}
                  </Link>
                  {inq.product?.price != null && (
                    <div className="muted small">{formatPrice(inq.product.price)}</div>
                  )}
                </td>
                <td>
                  <div>{inq.customer?.name || '—'}</div>
                  <div className="muted small">{inq.phone || inq.customer?.phone || inq.email}</div>
                </td>
                <td>
                  {inq.vendor?._id ? (
                    <Link to={`/vendors/${inq.vendor._id}`} className="strong-link">
                      {inq.vendor.shopName}
                    </Link>
                  ) : (
                    inq.vendor?.shopName || '—'
                  )}
                </td>
                <td><Status value={inq.status === 'new' ? 'pending' : inq.status} /></td>
              </tr>
            ))}
            {data && !(data.inquiries || []).length && (
              <tr>
                <td colSpan={5} className="muted">No viewing requests yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
