import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { formatDate, formatPrice } from '../../lib/format';
import { useSettings } from '../../context/SettingsContext';

export default function SellerFinance() {
  const { settings } = useSettings();
  const [data, setData] = useState(null);
  const [amount, setAmount] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => api('/vendor/finance').then(setData);
  useEffect(() => { load(); }, []);

  const request = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      const d = await api('/vendor/payouts', { method: 'POST', body: { amount: Number(amount) } });
      setMsg('Payout requested');
      setAmount('');
      setData((prev) => ({ ...prev, wallet: d.wallet }));
      load();
    } catch (err) {
      setMsg(err.message);
    }
  };

  if (!data) return <div className="skeleton block" />;
  const w = data.wallet;
  const min = settings.marketplace?.minPayoutAmount || 50;

  return (
    <div>
      <h1>Finance</h1>
      <p className="muted small">Funds stay in escrow until the buyer confirms receipt after delivery.</p>
      <div className="seller-stats">
        <div className="card"><span>Pending (escrow)</span><strong>{formatPrice(w.pendingBalance)}</strong></div>
        <div className="card"><span>Available</span><strong>{formatPrice(w.availableBalance)}</strong></div>
        <div className="card"><span>Lifetime earned</span><strong>{formatPrice(w.lifetimeEarnings)}</strong></div>
        <div className="card"><span>Fees paid</span><strong>{formatPrice(w.lifetimeCommission)}</strong></div>
      </div>

      <form className="card sell-form" onSubmit={request}>
        <h3>Request payout</h3>
        {msg && <div className="alert">{msg}</div>}
        <label>Amount (min GH₵{min})
          <input type="number" min={min} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </label>
        <button className="btn btn-primary">Request withdrawal</button>
      </form>

      <h3>Awaiting buyer confirmation</h3>
      {(data.pendingOrders || []).map((o) => (
        <div key={o._id} className="card order-row">
          <strong>{o.orderNumber}</strong>
          <span className="muted">{o.status}</span>
          <strong>{formatPrice(o.amount)}</strong>
        </div>
      ))}

      <h3>Payout history</h3>
      {(data.payouts || []).map((p) => (
        <div key={p._id} className="card order-row">
          <strong>{formatPrice(p.amount)}</strong>
          <span className={`status status-${p.status}`}>{p.status}</span>
          <span className="muted">{formatDate(p.createdAt)}</span>
        </div>
      ))}
    </div>
  );
}
