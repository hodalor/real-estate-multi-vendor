import { useEffect, useState } from 'react';
import { Rocket } from 'lucide-react';
import { api, formatDate, formatPrice, FALLBACK_IMG, uploadImages } from '../lib/api';
import { PageHeader, Empty, Pagination, Status, Modal } from '../components/ui';

export default function Boosts() {
  const [status, setStatus] = useState('pending_review');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [active, setActive] = useState(null);
  const [note, setNote] = useState('');
  const [adminProof, setAdminProof] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api('/admin/boosts', { params: { status, page, limit: 20 } }).then(setData);
  useEffect(() => { load().catch(() => setData({ boosts: [], total: 0, page: 1, pages: 0 })); }, [status, page]);

  const review = async (decision) => {
    setBusy(true);
    try {
      await api(`/admin/boosts/${active._id}/review`, {
        method: 'POST',
        body: { decision, reviewNote: note, adminProofUrl: adminProof || undefined },
      });
      setActive(null);
      setNote('');
      setAdminProof('');
      load();
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(false);
    }
  };

  const onProof = async (e) => {
    const files = e.target.files;
    if (!files?.length) return;
    try {
      const urls = await uploadImages(files, 'boosts');
      setAdminProof(urls[0]);
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <>
      <PageHeader title="Boosts" subtitle="Review offline/cash boost payments and monitor active boosts." />
      <div className="tabs-row">
        {['pending_review', 'active', 'rejected', 'expired', ''].map((s) => (
          <button key={s || 'all'} className={status === s ? 'active' : ''} onClick={() => { setStatus(s); setPage(1); }}>
            {s ? s.replace(/_/g, ' ') : 'All'}
          </button>
        ))}
      </div>
      <section className="panel flush">
        {!data ? (
          <div className="skeleton tall" />
        ) : data.boosts.length === 0 ? (
          <Empty icon={Rocket} title="No boost requests" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Product</th><th>Vendor</th><th>Days</th><th>Amount</th><th>Channel</th><th>Status</th><th>Date</th><th /></tr>
              </thead>
              <tbody>
                {data.boosts.map((b) => (
                  <tr key={b._id}>
                    <td>
                      <div className="product-cell">
                        <img src={b.product?.images?.[0] || FALLBACK_IMG} alt="" className="thumb" />
                        <strong>{b.product?.name}</strong>
                      </div>
                    </td>
                    <td>{b.vendor?.shopName}<span className="sub">{b.vendor?.phone}</span></td>
                    <td>{b.days}</td>
                    <td>{formatPrice(b.amount)}</td>
                    <td>{b.channel}</td>
                    <td><Status value={b.status} /></td>
                    <td className="muted">{formatDate(b.createdAt)}</td>
                    <td className="right">
                      {b.status === 'pending_review' && (
                        <button className="btn btn-sm btn-primary" onClick={() => setActive(b)}>Review</button>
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

      {active && (
        <Modal
          title="Review boost payment"
          onClose={() => setActive(null)}
          footer={(
            <>
              <button className="btn btn-outline" disabled={busy} onClick={() => review('reject')}>Reject</button>
              <button className="btn btn-primary" disabled={busy} onClick={() => review('approve')}>Confirm & activate</button>
            </>
          )}
        >
          <p><strong>{active.product?.name}</strong> · {active.days} day(s) · {formatPrice(active.amount)}</p>
          <p className="muted">Payer: {active.manual?.payerName} · {active.manual?.payerPhone} · {active.manual?.method}</p>
          {active.manual?.proofUrl && (
            <p><a href={active.manual.proofUrl} target="_blank" rel="noreferrer">View vendor POP</a></p>
          )}
          {active.manual?.proofUrl && !active.manual.proofUrl.match(/\.pdf/i) && (
            <img src={active.manual.proofUrl} alt="POP" style={{ maxWidth: '100%', borderRadius: 8, marginTop: 8 }} />
          )}
          <label className="field" style={{ marginTop: 12 }}>
            <span>Admin POP (optional)</span>
            <input type="file" accept="image/*,application/pdf" onChange={onProof} />
            {adminProof && <a href={adminProof} target="_blank" rel="noreferrer">Uploaded</a>}
          </label>
          <label className="field">
            <span>Note</span>
            <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </Modal>
      )}
    </>
  );
}
