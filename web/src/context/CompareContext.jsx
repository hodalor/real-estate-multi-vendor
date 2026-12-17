import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'heephomes_compare';
const MAX = 3;
const CompareContext = createContext(null);

export function CompareProvider({ children }) {
  const [ids, setIds] = useState(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(raw) ? raw.slice(0, MAX) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(ids));
  }, [ids]);

  const value = useMemo(() => ({
    ids,
    count: ids.length,
    has: (id) => ids.includes(id),
    toggle(id) {
      if (!id) return { ok: false, message: 'Missing listing' };
      setIds((prev) => {
        if (prev.includes(id)) return prev.filter((x) => x !== id);
        if (prev.length >= MAX) return prev;
        return [...prev, id];
      });
      return { ok: true };
    },
    remove(id) {
      setIds((prev) => prev.filter((x) => x !== id));
    },
    clear() {
      setIds([]);
    },
    max: MAX,
  }), [ids]);

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare() {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error('useCompare must be used inside CompareProvider');
  return ctx;
}
