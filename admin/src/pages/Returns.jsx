import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { api, formatDate, formatPrice } from '../lib/api';
import { PageHeader, Empty, Pagination, Status } from '../components/ui';
import { useAuth } from '../context/AuthContext';

export default function Returns() {
  const { can } = useAuth();
  const [status, setStatus] = useState('requested');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  const load = () => api('/admin/returns', { params: { status, page, limit: 20 } }).then(setData);
  useEffect(() => {
    load().catch(() => setData({ returns: [], total: 0, page: 1, pages: 0 }));
  }, [status, page]);

  const resolve = async (r, next) => {
    const adminNote = prompt(`Note for ${next}`) || '';
    await api(`/admin/returns/${r._id}/resolve`, {
      method: 'POST',
      body: { status: next, adminNote, issueRefund: next === 'refunded' },
    });
    load();
  };

  return (
    <>
      <PageHeader title="Returns" subtitle="Approve returns and issue Paystack refunds + escrow unwind." />
      <div className="tabs-row">
        {['requested', 'approved', 'refunded', 'rejected', 'closed', ''].map((s) => (
          <button key={s || 'all'} className={status === s ? 'active' : ''} onClick={() => { setStatus(s); setPage(1); }}>
            {s || 'All'}
          </button>
        ))}
      </div>
      <section className="panel flush">
        {!data ? <div className="skeleton tall" /> : data.returns.length === 0 ? (
          <Empty icon={RotateCcw} title="No returns" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Order</th><th>Customer</th><th>Reason</th><th>Amount</th><th>Status</th><th>Date</th><th /></tr>
              </thead>
              <tbody>
                {data.returns.map((r) => (
                  <tr key={r._id}>
                    <td><strong>{r.order?.orderNumber}</strong></td>
                    <td>{r.customer?.name}<span className="sub">{r.customer?.email}</span></td>
                    <td>{r.reason}</td>
                    <td>{formatPrice(r.refundAmount || r.order?.total)}</td>
                    <td><Status value={r.status} /></td>
                    <td className="muted">{formatDate(r.createdAt, true)}</td>
                    <td className="right">
                      {can('orders.manage') && ['requested', 'approved'].includes(r.status) && (
                        <>
                          <button className="btn btn-sm btn-primary" onClick={() => resolve(r, 'refunded')}>Refund</button>{' '}
                          <button className="btn btn-sm btn-outline" onClick={() => resolve(r, 'rejected')}>Reject</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination page={data.page} pages={data.pages} onChange={setPage} />}
      </section>
    </>
  );
}
