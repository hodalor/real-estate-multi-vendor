import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import { api, formatDate, formatPrice } from '../lib/api';
import { PageHeader, Status } from '../components/ui';

export default function VendorDetail() {
  const { id } = useParams();
  const [vendor, setVendor] = useState(null);
  const [productCount, setProductCount] = useState(0);
  const [rejectionReason, setRejectionReason] = useState('');
  const [badge, setBadge] = useState('verified');
  const [badgeNote, setBadgeNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const load = () =>
    api(`/admin/vendors/${id}`).then((d) => {
      setVendor(d.vendor);
      setProductCount(d.productCount || 0);
      setBadge(d.vendor.badge === 'none' ? 'verified' : d.vendor.badge);
    });

  useEffect(() => { load().catch((e) => setNotice({ type: 'error', text: e.message })); }, [id]);

  const review = async (status) => {
    setBusy(true);
    setNotice(null);
    try {
      const d = await api(`/admin/vendors/${id}`, {
        method: 'PATCH',
        body: { status, rejectionReason: status === 'rejected' ? rejectionReason : undefined },
      });
      setVendor(d.vendor);
      setNotice({ type: 'ok', text: `Vendor account ${status}` });
    } catch (e) {
      setNotice({ type: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const reviewKyc = async (kycDecision) => {
    setBusy(true);
    setNotice(null);
    try {
      const d = await api(`/admin/vendors/${id}`, {
        method: 'PATCH',
        body: {
          kycDecision,
          kycRejectionReason: kycDecision === 'reject' ? rejectionReason || 'KYC documents rejected' : undefined,
          badgeNote: kycDecision === 'approve' ? badgeNote || 'KYC documents verified' : undefined,
        },
      });
      setVendor(d.vendor);
      setNotice({
        type: 'ok',
        text: kycDecision === 'approve' ? 'KYC verified — checkmark granted' : 'KYC rejected',
      });
    } catch (e) {
      setNotice({ type: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const setVendorBadge = async () => {
    setBusy(true);
    try {
      const d = await api(`/admin/vendors/${id}`, { method: 'PATCH', body: { badge, badgeNote } });
      setVendor(d.vendor);
      setNotice({ type: 'ok', text: `Badge set to ${badge}` });
    } catch (e) {
      setNotice({ type: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  if (!vendor) return <div className="skeleton tall" style={{ minHeight: 280 }} />;

  const hasDocs = vendor.documents?.length > 0;
  const kycPending = vendor.kycStatus === 'pending' || (hasDocs && vendor.kycStatus !== 'verified' && vendor.kycStatus !== 'rejected');

  return (
    <>
      <PageHeader
        title={vendor.shopName}
        subtitle={`${vendor.email} · ${vendor.phone}`}
        actions={<Link to="/vendors" className="btn btn-outline"><ArrowLeft size={16} /> Back</Link>}
      />
      {notice && <div className={notice.type === 'ok' ? 'alert ok' : 'alert'}>{notice.text}</div>}

      <div className="grid-2">
        <section className="panel">
          <h3>KYC & profile</h3>
          <p className="muted">{vendor.about || 'No about text'}</p>
          <dl className="kv-list">
            <div><dt>Account status</dt><dd><Status value={vendor.status} /></dd></div>
            <div><dt>KYC status</dt><dd><Status value={vendor.kycStatus || (hasDocs ? 'pending' : 'not_submitted')} /></dd></div>
            <div><dt>Badge</dt><dd>{vendor.badge}</dd></div>
            <div><dt>Business</dt><dd>{vendor.businessType} {vendor.businessName ? `· ${vendor.businessName}` : ''}</dd></div>
            <div><dt>Reg #</dt><dd>{vendor.registrationNumber || '—'}</dd></div>
            <div><dt>Location</dt><dd>{[vendor.address, vendor.city, vendor.region].filter(Boolean).join(', ') || '—'}</dd></div>
            <div><dt>Applied</dt><dd>{formatDate(vendor.createdAt, true)}</dd></div>
            <div><dt>Products</dt><dd>{productCount}</dd></div>
          </dl>

          <h4 style={{ marginTop: 20 }}>Documents {hasDocs ? '' : '(none yet — optional)'}</h4>
          <div className="doc-grid">
            {(vendor.documents || []).map((d) => (
              <a key={d._id || d.url} href={d.url} target="_blank" rel="noreferrer" className="doc-card">
                {d.url?.match(/\.pdf($|\?)/i) ? (
                  <span>PDF · {d.type}</span>
                ) : (
                  <img src={d.url} alt={d.type} />
                )}
                <strong>{d.label || d.type}</strong>
              </a>
            ))}
            {!hasDocs && <p className="muted">No documents uploaded. Account can still be approved; verified checkmark waits for KYC.</p>}
          </div>
        </section>

        <section className="panel">
          <h3>Account review</h3>
          <p className="muted small">Approve the seller account so they can list products. Verified checkmark is separate and requires KYC docs.</p>
          <div className="stack-actions">
            <button className="btn btn-primary" disabled={busy || vendor.status === 'approved'} onClick={() => review('approved')}>
              <CheckCircle2 size={16} /> Approve seller account
            </button>
            <button className="btn btn-outline" disabled={busy} onClick={() => review('suspended')}>Suspend</button>
            <textarea
              rows={2}
              placeholder="Rejection / KYC rejection reason"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
            />
            <button className="btn btn-danger" disabled={busy} onClick={() => review('rejected')}>Reject account</button>
          </div>

          <h4 style={{ marginTop: 24 }}>KYC → verified checkmark</h4>
          {!hasDocs ? (
            <p className="muted small">No documents yet. When the vendor uploads them, a KYC request appears here.</p>
          ) : (
            <>
              <p className="muted small">
                {kycPending
                  ? 'Documents submitted — review and approve to grant the red verified checkmark.'
                  : `KYC is ${vendor.kycStatus}${vendor.kycRejectionReason ? `: ${vendor.kycRejectionReason}` : ''}.`}
              </p>
              <div className="stack-actions" style={{ marginTop: 8 }}>
                <button className="btn btn-primary" disabled={busy || vendor.kycStatus === 'verified'} onClick={() => reviewKyc('approve')}>
                  <ShieldCheck size={16} /> Approve KYC & grant checkmark
                </button>
                <button className="btn btn-outline" disabled={busy} onClick={() => reviewKyc('reject')}>Reject KYC</button>
              </div>
            </>
          )}

          <h4 style={{ marginTop: 24 }}>Badge tier</h4>
          <select value={badge} onChange={(e) => setBadge(e.target.value)}>
            <option value="none">None</option>
            <option value="verified">Verified (red)</option>
            <option value="gold">Gold</option>
            <option value="forest">Forest (highest)</option>
          </select>
          <input placeholder="Badge note" value={badgeNote} onChange={(e) => setBadgeNote(e.target.value)} style={{ marginTop: 8 }} />
          <button className="btn btn-primary" style={{ marginTop: 8 }} disabled={busy} onClick={setVendorBadge}>Update badge</button>

          <h4 style={{ marginTop: 24 }}>Wallet</h4>
          <dl className="kv-list">
            <div><dt>Pending (escrow)</dt><dd>{formatPrice(vendor.wallet?.pendingBalance)}</dd></div>
            <div><dt>Available</dt><dd>{formatPrice(vendor.wallet?.availableBalance)}</dd></div>
            <div><dt>Lifetime earned</dt><dd>{formatPrice(vendor.wallet?.lifetimeEarnings)}</dd></div>
            <div><dt>Commission taken</dt><dd>{formatPrice(vendor.wallet?.lifetimeCommission)}</dd></div>
          </dl>

          <h4 style={{ marginTop: 24 }}>Payout details</h4>
          <dl className="kv-list">
            <div><dt>MoMo</dt><dd>{vendor.bank?.momoNetwork} {vendor.bank?.momoNumber || '—'}</dd></div>
            <div><dt>Bank</dt><dd>{vendor.bank?.bankName} {vendor.bank?.accountNumber || '—'}</dd></div>
            <div><dt>Account name</dt><dd>{vendor.bank?.accountName || '—'}</dd></div>
          </dl>
        </section>
      </div>
    </>
  );
}
