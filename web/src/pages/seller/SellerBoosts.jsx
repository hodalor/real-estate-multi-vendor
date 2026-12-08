import { useEffect, useState } from 'react';
import { api, uploadFiles } from '../../lib/api';
import { formatDate, formatPrice } from '../../lib/format';
import { useSettings } from '../../context/SettingsContext';

export default function SellerBoosts() {
  const { settings } = useSettings();
  const [products, setProducts] = useState([]);
  const [boosts, setBoosts] = useState([]);
  const [productId, setProductId] = useState('');
  const [days, setDays] = useState(settings.marketplace?.boostMinDays || 1);
  const [quote, setQuote] = useState(null);
  const [manual, setManual] = useState({ payerPhone: '', method: 'cash', proofUrl: '', note: '' });
  const [msg, setMsg] = useState('');

  const load = () => {
    api('/vendor/products', { params: { status: 'active', limit: 100 } }).then((d) => setProducts(d.products || []));
    api('/vendor/boosts').then((d) => setBoosts(d.boosts || []));
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!days) return;
    api('/vendor/boosts/quote', { params: { days } }).then(setQuote).catch(() => setQuote(null));
  }, [days]);

  const online = async () => {
    setMsg('');
    try {
      const d = await api('/vendor/boosts/online', { method: 'POST', body: { productId, days, paymentMethod: 'mobile_money' } });
      if (d.payment?.authorizationUrl) window.location.assign(d.payment.authorizationUrl);
      else setMsg('Boost created');
    } catch (e) {
      setMsg(e.message);
    }
  };

  const submitManual = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      const d = await api('/vendor/boosts/manual', { method: 'POST', body: { productId, days, ...manual } });
      setMsg(d.message || 'Submitted for review');
      load();
    } catch (err) {
      setMsg(err.message);
    }
  };

  const uploadPop = async (files) => {
    const urls = await uploadFiles(files, 'boosts');
    setManual((m) => ({ ...m, proofUrl: urls[0] }));
  };

  if (!settings.marketplace?.boostEnabled) {
    return <div className="card"><h1>Boosts</h1><p className="muted">Boosting is currently disabled by admin.</p></div>;
  }

  return (
    <div>
      <h1>Boost products</h1>
      <p className="muted">Boosted listings get a green highlight and sit on top of the catalog. Rate: GH₵{settings.marketplace.boostDailyRate}/day.</p>
      {msg && <div className="alert">{msg}</div>}

      <div className="card sell-form">
        <label>Product
          <select required value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Select…</option>
            {products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
        </label>
        <label>Days
          <input
            type="number"
            min={settings.marketplace.boostMinDays}
            max={settings.marketplace.boostMaxDays}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          />
        </label>
        {quote && <p><strong>Total: {formatPrice(quote.amount)}</strong> ({quote.days} × {formatPrice(quote.dailyRate)})</p>}
        <button type="button" className="btn btn-primary" disabled={!productId} onClick={online}>Pay online & boost</button>
      </div>

      <form className="card sell-form" onSubmit={submitManual}>
        <h3>Manual / cash boost</h3>
        <p className="muted small">Pay cash or MoMo offline, upload POP — admin confirms before activation.</p>
        <label>Payer phone<input required value={manual.payerPhone} onChange={(e) => setManual({ ...manual, payerPhone: e.target.value })} /></label>
        <label>Method
          <select value={manual.method} onChange={(e) => setManual({ ...manual, method: e.target.value })}>
            <option value="cash">Cash</option>
            <option value="momo">MoMo</option>
            <option value="bank_transfer">Bank transfer</option>
          </select>
        </label>
        <label className="btn btn-outline btn-sm" style={{ width: 'fit-content' }}>
          Upload POP
          <input hidden type="file" accept="image/*,application/pdf" onChange={(e) => uploadPop(e.target.files)} />
        </label>
        {manual.proofUrl && <a href={manual.proofUrl} target="_blank" rel="noreferrer">Proof uploaded</a>}
        <label>Note<textarea rows={2} value={manual.note} onChange={(e) => setManual({ ...manual, note: e.target.value })} /></label>
        <button className="btn btn-outline" disabled={!productId}>Submit for admin review</button>
      </form>

      <h3>My boosts</h3>
      {boosts.map((b) => (
        <div key={b._id} className="card order-row">
          <div>
            <strong>{b.product?.name}</strong>
            <span className="muted small">{b.days} days · {b.channel}</span>
          </div>
          <span className={`status status-${b.status}`}>{b.status}</span>
          <strong>{formatPrice(b.amount)}</strong>
          <span className="muted">{formatDate(b.createdAt)}</span>
        </div>
      ))}
    </div>
  );
}
