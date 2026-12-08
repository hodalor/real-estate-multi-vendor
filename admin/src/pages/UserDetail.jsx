import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { STAFF_ROLE_LABELS } from '../lib/permissions';

const EMPTY = {
  name: '',
  email: '',
  phone: '',
  password: '',
  staffRole: 'custom',
  permissions: [],
  isActive: true,
};

export default function UserDetail() {
  const { id } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const { user: me, refreshMe } = useAuth();
  const [catalog, setCatalog] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        if (isNew) {
          const meta = await api('/admin/permissions');
          setCatalog(meta);
          setForm({ ...EMPTY, permissions: meta.presets?.custom || [] });
        } else {
          const d = await api(`/admin/staff/${id}`);
          setCatalog(d.catalog);
          setForm({
            name: d.user.name || '',
            email: d.user.email || '',
            phone: d.user.phone || '',
            password: '',
            staffRole: d.user.staffRole || 'custom',
            permissions: d.user.permissions || [],
            isActive: d.user.isActive !== false,
          });
        }
      } catch (e) {
        setError(e.message);
      }
    })();
  }, [id, isNew]);

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const applyRole = (staffRole) => {
    const preset = catalog?.presets?.[staffRole] || [];
    setForm((f) => ({
      ...f,
      staffRole,
      permissions: staffRole === 'super_admin' ? [...(catalog?.all || [])] : [...preset],
    }));
  };

  const togglePerm = (permId) => {
    if (form.staffRole === 'super_admin') return;
    setForm((f) => {
      const has = f.permissions.includes(permId);
      const permissions = has ? f.permissions.filter((p) => p !== permId) : [...f.permissions, permId];
      return { ...f, staffRole: 'custom', permissions };
    });
  };

  const toggleGroup = (group) => {
    if (form.staffRole === 'super_admin') return;
    const ids = group.permissions.map((p) => p.id);
    const allOn = ids.every((id) => form.permissions.includes(id));
    setForm((f) => {
      let permissions = f.permissions.filter((p) => !ids.includes(p));
      if (!allOn) permissions = [...permissions, ...ids];
      return { ...f, staffRole: 'custom', permissions };
    });
  };

  const groups = catalog?.groups || [];
  const roleMeta = useMemo(
    () => (catalog?.staffRoles || []).find((r) => r.id === form.staffRole),
    [catalog, form.staffRole]
  );

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    setError('');
    try {
      if (isNew) {
        const d = await api('/admin/staff', {
          method: 'POST',
          body: {
            name: form.name,
            email: form.email,
            phone: form.phone,
            password: form.password,
            staffRole: form.staffRole,
            permissions: form.permissions,
          },
        });
        setNotice('Staff user created');
        navigate(`/users/${d.user._id}`, { replace: true });
      } else {
        const body = {
          name: form.name,
          phone: form.phone,
          staffRole: form.staffRole,
          permissions: form.permissions,
          isActive: form.isActive,
        };
        if (form.password) body.password = form.password;
        await api(`/admin/staff/${id}`, { method: 'PATCH', body });
        setNotice('Permissions saved');
        if (String(me?._id) === String(id) && refreshMe) await refreshMe();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (error && !catalog) return <div className="alert">{error}</div>;
  if (!catalog) return <div className="skeleton tall" />;

  return (
    <>
      <PageHeader
        title={isNew ? 'Add staff user' : form.name || 'Staff user'}
        subtitle={roleMeta?.description || 'Granular menu access — check what this person can do.'}
        actions={
          <Link className="btn btn-outline" to="/users">
            <ArrowLeft size={16} /> Back
          </Link>
        }
      />
      {notice && <div className="alert success">{notice}</div>}
      {error && <div className="alert">{error}</div>}

      <form className="grid-2-1" onSubmit={save}>
        <div className="stack">
          <section className="panel">
            <div className="panel-head"><h3>Profile</h3></div>
            <div className="form-grid">
              <label>
                Full name
                <input required value={form.name} onChange={(e) => setField('name', e.target.value)} />
              </label>
              <label>
                Email
                <input
                  required
                  type="email"
                  value={form.email}
                  disabled={!isNew}
                  onChange={(e) => setField('email', e.target.value)}
                />
              </label>
              <label>
                Phone
                <input value={form.phone} onChange={(e) => setField('phone', e.target.value)} />
              </label>
              <label>
                {isNew ? 'Password' : 'Reset password'}
                <input
                  type="password"
                  required={isNew}
                  minLength={6}
                  placeholder={isNew ? 'Min 6 characters' : 'Leave blank to keep'}
                  value={form.password}
                  onChange={(e) => setField('password', e.target.value)}
                />
              </label>
              {!isNew && (
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setField('isActive', e.target.checked)}
                  />
                  Account active
                </label>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h3>Menu permissions</h3>
              <span className="muted">{form.permissions.length} selected</span>
            </div>
            <p className="panel-hint">
              Tick any menu regardless of role. Changing checkboxes switches the title to Custom so you can extend access without a new account.
            </p>
            <div className="perm-groups">
              {groups.map((group) => {
                const ids = group.permissions.map((p) => p.id);
                const onCount = ids.filter((id) => form.permissions.includes(id)).length;
                const allOn = onCount === ids.length;
                return (
                  <div key={group.id} className="perm-group">
                    <div className="perm-group-head">
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={allOn}
                          disabled={form.staffRole === 'super_admin'}
                          onChange={() => toggleGroup(group)}
                        />
                        <strong>{group.label}</strong>
                      </label>
                      <span className="muted">{onCount}/{ids.length}</span>
                    </div>
                    <div className="perm-list">
                      {group.permissions.map((p) => (
                        <label key={p.id} className="checkbox-row perm-item">
                          <input
                            type="checkbox"
                            checked={form.permissions.includes(p.id) || form.staffRole === 'super_admin'}
                            disabled={form.staffRole === 'super_admin'}
                            onChange={() => togglePerm(p.id)}
                          />
                          <span>{p.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="panel sticky-panel">
            <div className="panel-head"><h3>Role preset</h3></div>
            <p className="panel-hint">Jumia-style ops titles. Choosing a preset fills the checkboxes; you can still edit them.</p>
            <div className="role-cards">
              {(catalog.staffRoles || []).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`role-card ${form.staffRole === r.id ? 'active' : ''}`}
                  onClick={() => applyRole(r.id)}
                >
                  <strong>{r.label}</strong>
                  <span>{r.description}</span>
                </button>
              ))}
            </div>
            <div className="current-role">
              Current: <strong>{STAFF_ROLE_LABELS[form.staffRole] || form.staffRole}</strong>
            </div>
            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
              <Save size={16} /> {busy ? 'Saving…' : isNew ? 'Create staff' : 'Save permissions'}
            </button>
          </section>
        </div>
      </form>
    </>
  );
}
