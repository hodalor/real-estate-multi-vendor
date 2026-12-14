import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { api } from '../lib/api';
import ProductCard, { ProductSkeleton } from '../components/ProductCard';

export default function Wishlist() {
  const [products, setProducts] = useState(null);
  const [error, setError] = useState('');

  const load = () =>
    api('/wishlist')
      .then((d) => setProducts(d.products || []))
      .catch((e) => setError(e.message));

  useEffect(() => { load(); }, []);

  const remove = async (id) => {
    await api(`/wishlist/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="container" style={{ paddingTop: 28, paddingBottom: 64 }}>
      <h1>Saved</h1>
      <p className="muted">Properties you want to revisit.</p>
      {error && <div className="alert">{error}</div>}
      {!products ? (
        <div className="product-grid">{Array.from({ length: 4 }, (_, i) => <ProductSkeleton key={i} />)}</div>
      ) : products.length === 0 ? (
        <div className="empty">
          <Heart size={36} />
          <strong>No saved homes</strong>
          <p>Tap Saved on a property to keep it here.</p>
          <Link to="/listings" className="btn btn-primary">Browse listings</Link>
        </div>
      ) : (
        <div className="product-grid">
          {products.map((p) => (
            <div key={p._id} className="wishlist-item">
              <ProductCard product={p} />
              <button type="button" className="btn btn-outline btn-sm" onClick={() => remove(p._id)}>Remove</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
