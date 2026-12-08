import { useEffect, useState } from 'react';
import { Banknote } from 'lucide-react';
import { api, formatDate, formatPrice } from '../lib/api';
import { PageHeader, Empty, Pagination, Status } from '../components/ui';

export default function Payouts() {
  const [status, setStatus] = useState('requested');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  const load = () => api('/admin/payouts', { params: { status, page, limit: 20 } }).then(setData);
  useEffect(() => { load().catch(() => setData({ payouts: [], total: 0, page: 1, pages: 0 })); }, [status, page]);

  const process = async (p, next, payViaPaystack = false) => {
    const adminNote = prompt(`Note for marking payout as ${next}`) || '';
    const body = { status: next, adminNote, payViaPaystack };
    if (payViaPaystack) {
      const bankCode = prompt('Paystack bank/MoMo code (e.g. MTN, VOD, ATL) or leave blank to use saved network') || undefined;
      if (bankCode) body.bankCode = bankCode;
    }
    await api(`/admin/payouts/${p._id}`, { method: 'PATCH', body });
    load();
  };

  return (
    <>
      <PageHeader title="Vendor payouts" subtitle="Release available balances after buyer confirmation." />
      <div className="tabs-row">
        {['requested', 'processing', 'paid', 'rejected', ''].map((s) => (
          <button key={s || 'all'} className={status === s ? 'active' : ''} onClick={() => { setStatus(s); setPage(1); }}>
            {s || 'All'}
          </button>
        ))}
      </div>
      <section className="panel flush">
        {!data ? (
          <div className="skeleton tall" />
        ) : data.payouts.length === 0 ? (
          <Empty icon={Banknote} title="No payouts" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Vendor</th><th>Amount</th><th>Method</th><th>Destination</th><th>Status</th><th>Requested</th><th /></tr>
              </thead>
              <tbody>
                {data.payouts.map((p) => (
                  <tr key={p._id}>
                    <td><strong>{p.vendor?.shopName}</strong><span className="sub">{p.vendor?.phone}</span></td>
                    <td className="strong">{formatPrice(p.amount)}</td>
                    <td>{p.method}</td>
                    <td className="muted">
                      {p.method === 'momo'
                        ? `${p.destination?.momoNetwork || ''} ${p.destination?.momoNumber || ''}`
                        : `${p.destination?.bankName || ''} ${p.destination?.accountNumber || ''}`}
                    </td>
                    <td><Status value={p.status} /></td>
                    <td className="muted">{formatDate(p.createdAt, true)}</td>
                    <td className="right">
                      {p.status === 'requested' && (
                        <>
                          <button className="btn btn-sm btn-outline" onClick={() => process(p, 'processing')}>Processing</button>{' '}
                          <button className="btn btn-sm btn-primary" onClick={() => process(p, 'paid', true)}>Pay via Paystack</button>{' '}
                          <button className="btn btn-sm btn-outline" onClick={() => process(p, 'paid')}>Mark paid</button>{' '}
                          <button className="btn btn-sm" onClick={() => process(p, 'rejected')}>Reject</button>
                        </>
                      )}
                      {p.status === 'processing' && (
                        <>
                          <button className="btn btn-sm btn-primary" onClick={() => process(p, 'paid', true)}>Pay via Paystack</button>{' '}
                          <button className="btn btn-sm btn-outline" onClick={() => process(p, 'paid')}>Mark paid</button>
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
