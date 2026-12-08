import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Store } from 'lucide-react';
import { api, formatDate } from '../lib/api';
import { PageHeader, Empty, Pagination, Status } from '../components/ui';
import AssignSelect from '../components/AssignSelect';
import { useAuth } from '../context/AuthContext';

const STATUSES = ['', 'pending', 'approved', 'rejected', 'suspended'];
const BADGE_CLASS = { verified: 'badge-verified', gold: 'badge-gold', forest: 'badge-forest' };

export default function Vendors() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const canAssign = can('vendors.assign') || can('vendors.view_all');
  const [filters, setFilters] = useState({ status: 'pending', q: '', assigned: '', page: 1 });
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);

  useEffect(() => {
    api('/admin/vendors', { params: { ...filters, limit: 20 } }).then(setData).catch(() => setData({ vendors: [], total: 0, page: 1, pages: 0 }));
  }, [filters]);

  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => (f.q === q ? f : { ...f, q, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <>
      <PageHeader title="Listers/Owners" subtitle={data ? `${data.total} applications` : 'Loading…'} />
      <div className="tabs-row">
        {STATUSES.map((s) => (
          <button key={s || 'all'} className={filters.status === s ? 'active' : ''} onClick={() => setFilters({ ...filters, status: s, page: 1 })}>
            {s || 'All'}
          </button>
        ))}
      </div>
      <section className="panel flush">
        <div className="toolbar">
          <div className="search">
            <Search size={17} />
            <input placeholder="Search shop, email, phone, city" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {can('vendors.view_all') && (
            <select value={filters.assigned} onChange={(e) => setFilters({ ...filters, assigned: e.target.value, page: 1 })}>
              <option value="">All assignees</option>
              <option value="me">Assigned to me</option>
              <option value="unassigned">Unassigned</option>
            </select>
          )}
        </div>
        {!data ? (
          <div className="skeleton tall" />
        ) : data.vendors.length === 0 ? (
          <Empty icon={Store} title="No listers" text="Lister/owner cases assigned to you will appear here." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Shop</th><th>Contact</th><th>City</th><th>Account</th><th>KYC</th><th>Badge</th><th>Assignee</th><th>Applied</th></tr>
              </thead>
              <tbody>
                {data.vendors.map((v) => (
                  <tr key={v._id} className="clickable" onClick={() => navigate(`/vendors/${v._id}`)}>
                    <td>
                      <div className="product-cell">
                        {v.logo ? <img src={v.logo} alt="" className="thumb" /> : <div className="avatar sm">{v.shopName?.[0]}</div>}
                        <div><strong>{v.shopName}</strong><span>{v.businessType?.replace('_', ' ')}</span></div>
                      </div>
                    </td>
                    <td>{v.email}<span className="sub">{v.phone}</span></td>
                    <td className="muted">{v.city || '—'}</td>
                    <td><Status value={v.status} /></td>
                    <td>
                      <Status value={v.kycStatus || (v.documents?.length ? 'pending' : 'not_submitted')} />
                    </td>
                    <td>
                      {v.badge && v.badge !== 'none' ? (
                        <span className={`vendor-badge ${BADGE_CLASS[v.badge] || ''}`}>{v.badge}</span>
                      ) : '—'}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {canAssign ? (
                        <AssignSelect
                          value={v.assignedTo}
                          onAssign={async (assignedTo) => {
                            await api(`/admin/vendors/${v._id}/assign`, { method: 'POST', body: { assignedTo } });
                            setFilters((f) => ({ ...f }));
                          }}
                        />
                      ) : (
                        <span className="muted">{v.assignedTo?.name || '—'}</span>
                      )}
                    </td>
                    <td className="muted">{formatDate(v.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination page={data.page} pages={data.pages} onChange={(page) => setFilters({ ...filters, page })} />}
      </section>
    </>
  );
}
