import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { api } from '../../lib/api';
import { formatDate, formatPrice, listingTypeLabel } from '../../lib/format';

const STATUS_LABELS = {
  pending: 'Awaiting your reply',
  new: 'Awaiting your reply',
  contacted: 'Awaiting your reply',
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
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function SellerOrders() {
  const [data, setData] = useState(null);
  const [busyId, setBusyId] = useState('');
  const [filter, setFilter] = useState('pending');
  const [proposeId, setProposeId] = useState('');
  const [proposeAt, setProposeAt] = useState('');

  const load = () =>
    api('/vendor/inquiries', {
      params: { limit: 50, ...(filter ? { status: filter } : {}) },
    }).then(setData);

  useEffect(() => { load(); }, [filter]);

  const decide = async (id, decision) => {
    const note =
      decision === 'declined'
        ? prompt('Optional note for the buyer (e.g. suggest another day)') || ''
        : '';
    setBusyId(id);
    try {
      await api(`/vendor/inquiries/${id}`, {
        method: 'PATCH',
        body: { decision, vendorNote: note || undefined },
      });
      await load();
    } catch (e) {
      alert(e.message);
    } finally {
      setBusyId('');
    }
  };

  const propose = async (id) => {
    if (!proposeAt) {
      alert('Pick a date and time to propose');
      return;
    }
    setBusyId(id);
    try {
      await api(`/vendor/inquiries/${id}`, {
        method: 'PATCH',
        body: { proposedViewingAt: proposeAt, vendorNote: 'Suggested another time' },
      });
      setProposeId('');
      setProposeAt('');
      await load();
    } catch (e) {
      alert(e.message);
    } finally {
      setBusyId('');
    }
  };

  const markDone = async (id, status) => {
    setBusyId(id);
    try {
      await api(`/vendor/inquiries/${id}`, { method: 'PATCH', body: { status } });
      await load();
    } catch (e) {
      alert(e.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <div>
      <h1>Viewing requests</h1>
      <p className="muted small">
        Buyers book a day and time. Accept if you are available, or decline and leave a note.
      </p>

      <div className="chips" style={{ marginBottom: 16 }}>
        {[
          ['pending', 'Pending'],
          ['proposed', 'Proposed'],
          ['accepted', 'Accepted'],
          ['declined', 'Declined'],
          ['', 'All'],
        ].map(([v, l]) => (
          <button
            key={l}
            type="button"
            className={`chip ${filter === v ? 'active' : ''}`}
            onClick={() => setFilter(v)}
          >
            {l}
          </button>
        ))}
      </div>

      <div className="order-list">
        {(data?.inquiries || []).map((inq) => {
          const status = inq.status === 'new' || inq.status === 'contacted' ? 'pending' : inq.status;
          const awaiting = status === 'pending';
          return (
            <div key={inq._id} className="card order-row seller-order">
              <div>
                <strong>{inq.product?.name || 'Listing'}</strong>
                <span className="muted small">
                  Requested {formatDate(inq.createdAt)}
                  {inq.product?.listingType ? ` · ${listingTypeLabel(inq.product)}` : ''}
                  {inq.product?.price != null ? ` · ${formatPrice(inq.product.price, inq.product)}` : ''}
                </span>
                <p style={{ marginTop: 8, fontWeight: 600 }}>
                  Viewing: {formatWhen(inq.preferredViewingAt)}
                </p>
                {inq.proposedViewingAt && (
                  <p className="muted small">Proposed: {formatWhen(inq.proposedViewingAt)}</p>
                )}
                <div className="muted small">
                  {inq.customer?.name || 'Buyer'}
                  {inq.phone ? ` · ${inq.phone}` : ''}
                  {inq.email ? ` · ${inq.email}` : ''}
                </div>
                {inq.message && <p style={{ marginTop: 8 }}>{inq.message}</p>}
                {inq.vendorNote && <p className="muted small">Your note: {inq.vendorNote}</p>}
              </div>
              <span className={`status status-${status}`}>{STATUS_LABELS[status] || status}</span>
              <div className="seller-order-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {awaiting && (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyId === inq._id}
                      onClick={() => decide(inq._id, 'accepted')}
                    >
                      <Check size={14} /> Accept
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busyId === inq._id}
                      onClick={() => decide(inq._id, 'declined')}
                    >
                      <X size={14} /> Decline
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busyId === inq._id}
                      onClick={() => setProposeId(proposeId === inq._id ? '' : inq._id)}
                    >
                      Propose time
                    </button>
                  </>
                )}
                {proposeId === inq._id && (
                  <div className="form-row" style={{ width: '100%' }}>
                    <input
                      type="datetime-local"
                      value={proposeAt}
                      onChange={(e) => setProposeAt(e.target.value)}
                    />
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => propose(inq._id)}>
                      Send
                    </button>
                  </div>
                )}
                {status === 'accepted' && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busyId === inq._id}
                    onClick={() => markDone(inq._id, 'completed')}
                  >
                    Mark completed
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {data && (data.inquiries || []).length === 0 && (
          <p className="muted">No viewing requests in this list.</p>
        )}
      </div>
    </div>
  );
}
