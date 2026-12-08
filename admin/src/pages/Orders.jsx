import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ShoppingCart, Bell } from 'lucide-react';
import { api, formatDate, formatPrice, ORDER_STATUSES, PAYMENT_LABELS } from '../lib/api';
import { PageHeader, Status, Empty, Pagination, Modal } from '../components/ui';
import AssignSelect from '../components/AssignSelect';
import { useAuth } from '../context/AuthContext';

export default function Orders() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const canAssign = can('orders.assign') || can('orders.view_all');
  const [filters, setFilters] = useState({ status: '', paymentStatus: '', q: '', delayed: '', assigned: '', page: 1 });
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const [remindOrder, setRemindOrder] = useState(null);
  const [remindMsg, setRemindMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/admin/orders', { params: { ...filters, limit: 20 } }).then(setData);
  }, [filters]);

  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => (f.q === q ? f : { ...f, q, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [q]);

  const sendReminder = async () => {
    setBusy(true);
    try {
      await api(`/admin/orders/${remindOrder._id}/remind`, { method: 'POST', body: { message: remindMsg || undefined } });
      setRemindOrder(null);
      setRemindMsg('');
      setFilters((f) => ({ ...f }));
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Orders/Inquiries" subtitle={data ? `${data.total} records` : 'Loading…'} />

      <div className="tabs-row">
        <button className={!filters.status && !filters.delayed ? 'active' : ''} onClick={() => setFilters({ ...filters, status: '', delayed: '', page: 1 })}>All</button>
        <button className={filters.delayed === 'true' ? 'active' : ''} onClick={() => setFilters({ ...filters, delayed: 'true', status: '', page: 1 })}>Delayed</button>
        <button
          className={filters.status === 'ready_for_pickup' || filters.status === 'at_hub' ? 'active' : ''}
          onClick={() => setFilters({ ...filters, delayed: '', status: 'ready_for_pickup', page: 1 })}
        >
          Hub queue
        </button>
        {ORDER_STATUSES.map((s) => (
          <button key={s} className={filters.status === s ? 'active' : ''} onClick={() => setFilters({ ...filters, status: s, delayed: '', page: 1 })}>
            {s.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      <section className="panel flush">
        <div className="toolbar">
          <div className="search">
            <Search size={17} />
            <input placeholder="Search order #, customer name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select value={filters.paymentStatus} onChange={(e) => setFilters({ ...filters, paymentStatus: e.target.value, page: 1 })}>
            <option value="">Any payment</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="held_in_escrow">In escrow</option>
            <option value="released">Released</option>
            <option value="refunded">Refunded</option>
          </select>
          {can('orders.view_all') && (
            <select value={filters.assigned} onChange={(e) => setFilters({ ...filters, assigned: e.target.value, page: 1 })}>
              <option value="">All assignees</option>
              <option value="me">Assigned to me</option>
              <option value="unassigned">Unassigned</option>
            </select>
          )}
        </div>

        {!data ? (
          <div className="skeleton tall" />
        ) : data.orders.length === 0 ? (
          <Empty icon={ShoppingCart} title="No orders match" text="Orders assigned to you will appear here." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Vendor</th>
                  <th>Date</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Assignee</th>
                  <th className="right">Total</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.orders.map((o) => (
                  <tr key={o._id}>
                    <td className="clickable" onClick={() => navigate(`/orders/${o._id}`)}>
                      <strong>{o.orderNumber}</strong>
                      <span className="sub">{o.channel}</span>
                    </td>
                    <td>
                      {o.shippingAddress.fullName}
                      <span className="sub">{o.shippingAddress.phone}</span>
                    </td>
                    <td className="muted">{o.primaryVendor?.shopName || 'Platform'}</td>
                    <td className="muted">{formatDate(o.createdAt, true)}</td>
                    <td>
                      <Status value={o.paymentStatus} />
                      <span className="sub">{PAYMENT_LABELS[o.paymentMethod]}</span>
                    </td>
                    <td><Status value={o.status} /></td>
                    <td>
                      {canAssign ? (
                        <AssignSelect
                          value={o.assignedTo}
                          onAssign={async (assignedTo) => {
                            await api(`/admin/orders/${o._id}/assign`, { method: 'POST', body: { assignedTo } });
                            setFilters((f) => ({ ...f }));
                          }}
                        />
                      ) : (
                        <span className="muted">{o.assignedTo?.name || '—'}</span>
                      )}
                    </td>
                    <td className="right strong">{formatPrice(o.total)}</td>
                    <td className="right">
                      {o.primaryVendor && ['pending', 'confirmed', 'processing'].includes(o.status) && (
                        <button
                          className="btn btn-sm btn-outline"
                          onClick={(e) => { e.stopPropagation(); setRemindOrder(o); }}
                          title="Remind vendor"
                        >
                          <Bell size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination page={data.page} pages={data.pages} onChange={(page) => setFilters({ ...filters, page })} />}
      </section>

      {remindOrder && (
        <Modal
          title={`Remind vendor · ${remindOrder.orderNumber}`}
          onClose={() => setRemindOrder(null)}
          footer={(
            <>
              <button className="btn btn-outline" onClick={() => setRemindOrder(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy} onClick={sendReminder}>Send reminder</button>
            </>
          )}
        >
          <p className="muted">Vendor: {remindOrder.primaryVendor?.shopName} · {remindOrder.primaryVendor?.phone}</p>
          <textarea
            rows={4}
            placeholder="Optional custom message"
            value={remindMsg}
            onChange={(e) => setRemindMsg(e.target.value)}
          />
        </Modal>
      )}
    </>
  );
}
