import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, UserCog } from 'lucide-react';
import { api, formatDate } from '../lib/api';
import { PageHeader, Empty, Pagination, Status } from '../components/ui';
import { STAFF_ROLE_LABELS } from '../lib/permissions';

export default function Users() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [staffRole, setStaffRole] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () =>
    api('/admin/staff', { params: { q, staffRole, page, limit: 20 } })
      .then(setData)
      .catch((e) => setError(e.message));

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, staffRole, page]);

  return (
    <>
      <PageHeader
        title="Staff users"
        subtitle={data ? `${data.total} console users` : 'Loading…'}
        actions={
          <Link className="btn btn-primary" to="/users/new">
            <Plus size={16} /> Add staff
          </Link>
        }
      />
      {error && <div className="alert">{error}</div>}
      <div className="tabs-row">
        <button className={!staffRole ? 'active' : ''} onClick={() => { setStaffRole(''); setPage(1); }}>All</button>
        {(data?.staffRoles || Object.keys(STAFF_ROLE_LABELS).map((id) => ({ id, label: STAFF_ROLE_LABELS[id] }))).map((r) => (
          <button
            key={r.id}
            className={staffRole === r.id ? 'active' : ''}
            onClick={() => { setStaffRole(r.id); setPage(1); }}
          >
            {r.label}
          </button>
        ))}
      </div>
      <section className="panel flush">
        <div className="toolbar">
          <div className="search">
            <Search size={17} />
            <input placeholder="Search name or email" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          </div>
        </div>
        {!data ? (
          <div className="skeleton tall" />
        ) : data.users.length === 0 ? (
          <Empty icon={UserCog} title="No staff users" text="Create Operations (OR), Catalog (ER), Finance, and Support accounts." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Permissions</th>
                  <th>Status</th>
                  <th>Last login</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u._id} className="clickable" onClick={() => navigate(`/users/${u._id}`)}>
                    <td>
                      <div className="product-cell">
                        <div className="avatar sm">{u.name?.[0]}</div>
                        <div>
                          <strong>{u.name}</strong>
                          <span>{u.email}</span>
                        </div>
                      </div>
                    </td>
                    <td>{STAFF_ROLE_LABELS[u.staffRole] || u.staffRole || '—'}</td>
                    <td className="muted">{(u.permissions || []).length} menus</td>
                    <td><Status value={u.isActive ? 'active' : 'suspended'} /></td>
                    <td className="muted">{u.lastLoginAt ? formatDate(u.lastLoginAt, true) : '—'}</td>
                    <td className="right">
                      <button className="btn btn-sm btn-outline" onClick={(e) => { e.stopPropagation(); navigate(`/users/${u._id}`); }}>
                        Edit
                      </button>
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
