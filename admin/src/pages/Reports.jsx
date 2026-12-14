import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { PageHeader, Status } from '../components/ui';

const FILTERS = [
  ['open', 'Open'],
  ['reviewed', 'Reviewed'],
  ['actioned', 'Taken down'],
  ['dismissed', 'Dismissed'],
  ['', 'All'],
];

export default function Reports() {
  const [status, setStatus] = useState('open');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = () =>
    api('/admin/reports', { params: { limit: 50, ...(status ? { status } : {}) } })
      .then(setData)
      .catch((e) => setError(e.message));

  useEffect(() => {
    setError('');
    load();
  }, [status]);

  const act = async (id, body) => {
    setBusy(id);
    try {
      await api(`/admin/reports/${id}`, { method: 'PATCH', body });
      await load();
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <PageHeader title="Reports" subtitle="Buyer flags on listings. Take down fakes, sold homes, or scams." />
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
              <th>Listing</th>
              <th>Reason</th>
              <th>Reporter</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(data?.reports || []).map((r) => (
              <tr key={r._id}>
                <td>
                  <Link to={`/products/${r.product?._id || r.product}`} className="strong-link">
                    {r.product?.name || 'Listing'}
                  </Link>
                  <div className="muted small">{r.product?.status}</div>
                </td>
                <td>
                  <strong>{String(r.reason || '').replace(/_/g, ' ')}</strong>
                  {r.details && <div className="muted small">{r.details}</div>}
                </td>
                <td>
                  <div>{r.reporter?.name}</div>
                  <div className="muted small">{r.reporter?.email}</div>
                </td>
                <td><Status value={r.status} /></td>
                <td>
                  {r.status === 'open' && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busy === r._id}
                        onClick={() => act(r._id, { takeDown: true, status: 'actioned' })}
                      >
                        Take down
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busy === r._id}
                        onClick={() => act(r._id, { status: 'dismissed' })}
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {data && (data.reports || []).length === 0 && (
              <tr><td colSpan={5} className="muted">No reports in this list.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
