import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Scale, X } from 'lucide-react';
import { api } from '../lib/api';
import { useCompare } from '../context/CompareContext';
import { formatPrice, listingTypeLabel, FALLBACK_IMG } from '../lib/format';
import { listingPath, listingsPath } from '../lib/paths';

export default function Compare() {
  const { ids, remove, clear } = useCompare();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const rows = [];
      for (const id of ids) {
        try {
          const d = await api(`/products/${id}`);
          if (d.product) rows.push(d.product);
        } catch {
          /* listing may have been taken down */
        }
      }
      if (!cancelled) {
        setItems(rows);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [ids]);

  if (!ids.length) {
    return (
      <div className="container empty">
        <Scale size={44} strokeWidth={1.3} />
        <h3>Compare homes</h3>
        <p className="muted">Add up to three listings from a property page, then compare price, beds and location side by side.</p>
        <Link to={listingsPath} className="btn btn-primary">Browse listings</Link>
      </div>
    );
  }

  const rows = [
    ['Price', (p) => formatPrice(p.price, p)],
    ['Type', (p) => listingTypeLabel(p)],
    ['Beds', (p) => p.bedrooms || '—'],
    ['Baths', (p) => p.bathrooms || '—'],
    ['Area', (p) => (p.areaSqm ? `${p.areaSqm} m²` : '—')],
    ['Region', (p) => p.location?.region || '—'],
    ['City', (p) => p.location?.city || '—'],
    ['Suburb', (p) => p.location?.suburb || '—'],
    ['Furnishing', (p) => (p.furnishing && p.furnishing !== 'na' ? p.furnishing.replace('_', ' ') : '—')],
    ['Lister', (p) => p.vendor?.shopName || '—'],
  ];

  return (
    <div className="container compare-page">
      <div className="section-head">
        <div>
          <h1>Compare</h1>
          <p className="muted">{items.length} of 3 listings</p>
        </div>
        <button type="button" className="btn btn-outline" onClick={clear}>Clear all</button>
      </div>
      {loading ? <div className="skeleton block" /> : (
        <div className="compare-table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th />
                {items.map((p) => (
                  <th key={p._id}>
                    <button type="button" className="icon-btn compare-remove" onClick={() => remove(p._id)} aria-label="Remove">
                      <X size={16} />
                    </button>
                    <Link to={listingPath(p.slug)}>
                      <img src={p.images?.[0] || FALLBACK_IMG} alt="" />
                      <strong>{p.name}</strong>
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, fn]) => (
                <tr key={label}>
                  <th>{label}</th>
                  {items.map((p) => <td key={p._id}>{fn(p)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
