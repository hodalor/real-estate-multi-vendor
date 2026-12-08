import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck, Package, Users, ArrowRight, Store, ShieldCheck,
} from 'lucide-react';
import { api, formatDate, FALLBACK_IMG } from '../lib/api';
import { PageHeader, StatCard, Status, Empty } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { STAFF_ROLE_LABELS } from '../lib/permissions';

export default function Dashboard() {
  const { user, can } = useAuth();
  const [data, setData] = useState(null);
  const [viewings, setViewings] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/admin/dashboard', { params: { days: 30 } })
      .then(setData)
      .catch((e) => setError(e.message));
    if (can('orders.view') || can('customers.view') || can('vendors.view')) {
      api('/admin/inquiries', { params: { limit: 8, status: 'pending' } })
        .then((d) => setViewings(d.inquiries || []))
        .catch(() => setViewings([]));
    }
  }, [can]);

  if (error) return <div className="alert">{error}</div>;
  if (!data) return <div className="skeleton tall" />;

  const { summary, queues } = data;

  const queueCards = [
    (can('orders.view') || can('customers.view')) && {
      to: '/viewings',
      label: 'Pending viewings',
      value: viewings.length || queues?.myOrders || 0,
      icon: CalendarCheck,
      tone: 'dark',
    },
    can('moderation.products') && {
      to: '/moderation',
      label: 'Listing approvals',
      value: queues?.pendingProducts,
      icon: ShieldCheck,
      tone: 'amber',
    },
    can('vendors.view') && {
      to: '/vendors',
      label: 'Lister approvals',
      value: queues?.pendingVendors,
      icon: Store,
      tone: 'green',
    },
    can('products.view') && {
      to: '/products',
      label: 'Active properties',
      value: summary?.products,
      icon: Package,
      tone: 'blue',
    },
    can('customers.view') && summary?.customers != null && {
      to: '/customers',
      label: 'Buyers',
      value: summary.customers,
      icon: Users,
      tone: 'green',
    },
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle={`${STAFF_ROLE_LABELS[user?.staffRole] || 'Staff'} · NovaHomes queues`}
      />

      {queueCards.length > 0 && (
        <div className="stats">
          {queueCards.map((c) => (
            <Link key={c.label} to={c.to} className="stat-link">
              <StatCard label={c.label} value={c.value ?? 0} icon={c.icon} tone={c.tone} />
            </Link>
          ))}
        </div>
      )}

      <div className="grid-2-1">
        <section className="panel">
          <div className="panel-head">
            <h3>Pending viewing requests</h3>
            <Link to="/viewings" className="link">View all <ArrowRight size={14} /></Link>
          </div>
          {viewings.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Property</th>
                  <th>Buyer</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {viewings.map((inq) => (
                  <tr key={inq._id}>
                    <td>{inq.preferredViewingAt ? formatDate(inq.preferredViewingAt) : '—'}</td>
                    <td>
                      <Link to={`/products/${inq.product?._id || inq.product}`} className="strong-link">
                        {inq.product?.name || 'Listing'}
                      </Link>
                    </td>
                    <td>{inq.customer?.name || inq.phone || '—'}</td>
                    <td><Status value={inq.status === 'new' ? 'pending' : inq.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty icon={CalendarCheck} title="No pending viewings" text="New booking requests will show up here." />
          )}
        </section>

        <section className="panel">
          <div className="panel-head"><h3>Quick links</h3></div>
          <div className="stack">
            <Link to="/moderation" className="mini-row">
              <span className="stat-icon tone-amber"><ShieldCheck size={18} /></span>
              <div><strong>Moderation</strong><span>Approve property listings</span></div>
            </Link>
            <Link to="/vendors" className="mini-row">
              <span className="stat-icon tone-green"><Store size={18} /></span>
              <div><strong>Listers</strong><span>Approve owners & agencies</span></div>
            </Link>
            <Link to="/products" className="mini-row">
              <span className="stat-icon tone-blue"><Package size={18} /></span>
              <div><strong>Properties</strong><span>Manage the catalog</span></div>
              {summary?.products != null && <img src={FALLBACK_IMG} alt="" style={{ display: 'none' }} />}
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
