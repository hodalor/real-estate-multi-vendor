import { useEffect, useState } from 'react';
import { api } from '../lib/api';

/**
 * Compact assignee picker for order / product / vendor / dispute rows.
 */
export default function AssignSelect({ value, onAssign, disabled, staffFilter }) {
  const [staff, setStaff] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/admin/staff/assignable')
      .then((d) => {
        let list = d.users || [];
        if (staffFilter) list = list.filter(staffFilter);
        setStaff(list);
      })
      .catch(() => setStaff([]));
  }, [staffFilter]);

  const currentId = value?._id || value || '';

  const change = async (e) => {
    const next = e.target.value || null;
    setBusy(true);
    try {
      await onAssign(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <select
      className="assign-select"
      value={currentId}
      onChange={change}
      disabled={disabled || busy}
      onClick={(e) => e.stopPropagation()}
      title="Assign to staff"
    >
      <option value="">Unassigned</option>
      {staff.map((s) => (
        <option key={s._id} value={s._id}>
          {s.name}
        </option>
      ))}
    </select>
  );
}
