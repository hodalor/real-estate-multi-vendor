import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MapPin, Star, Package, BadgeCheck, MessageCircle } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import ProductCard, { ProductSkeleton } from '../components/ProductCard';
import VendorBadge from '../components/VendorBadge';
import { FALLBACK_IMG, formatDate } from '../lib/format';

function Stars({ value, onChange, size = 18 }) {
  return (
    <div className="star-picker" role="group" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className={n <= value ? 'on' : ''}
          onClick={() => onChange?.(n)}
          disabled={!onChange}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
        >
          <Star size={size} fill={n <= value ? 'currentColor' : 'none'} />
        </button>
      ))}
    </div>
  );
}

export default function VendorShop() {
  const { slug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('products');
  const [reviews, setReviews] = useState([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    api(`/vendors/${slug}`, { params: { limit: 48 } })
      .then((d) => {
        setData(d);
        setReviews(d.reviews || []);
      })
      .catch((e) => setError(e.message));
  }, [slug]);

  useEffect(() => { load(); }, [load]);

  // Live poll for new vendor comments
  useEffect(() => {
    if (!data?.vendor?._id) return undefined;
    let since = new Date().toISOString();
    const tick = () => {
      api(`/vendors/${data.vendor._id}/reviews`, { params: { since, limit: 30 } })
        .then((d) => {
          if (d.reviews?.length) {
            setReviews((prev) => {
              const map = new Map(prev.map((r) => [r._id, r]));
              d.reviews.forEach((r) => map.set(r._id, r));
              return [...map.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            });
            setData((prev) => prev && ({
              ...prev,
              stats: {
                ...prev.stats,
                reviewCount: d.total ?? prev.stats?.reviewCount,
              },
            }));
          }
          since = d.serverTime || new Date().toISOString();
        })
        .catch(() => {});
    };
    const id = setInterval(tick, 8000);
    return () => clearInterval(id);
  }, [data?.vendor?._id]);

  const submitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login', { state: { from: `/vendors/${slug}` } });
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const res = await api(`/vendors/${data.vendor._id}/reviews`, {
        method: 'POST',
        body: { rating, comment },
      });
      setReviews((prev) => [res.review, ...prev.filter((r) => r._id !== res.review._id)]);
      setData((prev) => prev && ({
        ...prev,
        vendor: { ...prev.vendor, rating: res.vendor.rating, reviewCount: res.vendor.reviewCount },
        stats: { ...prev.stats, rating: res.vendor.rating, reviewCount: res.vendor.reviewCount },
      }));
      setComment('');
      setNotice('Thanks — your review is live.');
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (error) return <div className="container empty"><h3>{error}</h3></div>;
  if (!data) return <div className="container"><div className="skeleton block" style={{ height: 360 }} /></div>;

  const { vendor, products, stats } = data;
  const ratingValue = stats?.rating || vendor.rating || 0;

  return (
    <div className="vendor-profile">
      <div
        className="vp-cover"
        style={{ backgroundImage: `url(${vendor.coverImage || FALLBACK_IMG})` }}
      />
      <div className="container vp-shell">
        <div className="vp-identity">
          <img className="vp-avatar" src={vendor.logo || FALLBACK_IMG} alt="" />
          <div className="vp-id-main">
            <div className="vp-title-row">
              <h1>{vendor.shopName}</h1>
              <VendorBadge badge={vendor.badge} />
            </div>
            {vendor.tagline && <p className="muted">{vendor.tagline}</p>}
            <div className="vp-meta">
              {(vendor.city || vendor.region) && (
                <span><MapPin size={14} /> {[vendor.city, vendor.region].filter(Boolean).join(', ')}</span>
              )}
              <span className="vp-rating">
                <Star size={14} fill="currentColor" /> {ratingValue ? ratingValue.toFixed(1) : 'New'}
                <em>({stats?.reviewCount || vendor.reviewCount || 0})</em>
              </span>
            </div>
          </div>
          <div className="vp-stats">
            <div><strong>{stats?.products ?? products?.length ?? 0}</strong><span>Products</span></div>
            <div><strong>{stats?.closedDeals ?? 0}</strong><span>Closed deals</span></div>
            <div><strong>{stats?.soldCount ?? vendor.soldCount ?? 0}</strong><span>Items sold</span></div>
          </div>
        </div>

        {vendor.about && (
          <div className="vp-about card-lite">
            <h3>About</h3>
            <p>{vendor.about}</p>
          </div>
        )}

        <div className="vp-tabs">
          <button className={tab === 'products' ? 'active' : ''} onClick={() => setTab('products')}>
            <Package size={16} /> Products
          </button>
          <button className={tab === 'reviews' ? 'active' : ''} onClick={() => setTab('reviews')}>
            <MessageCircle size={16} /> Reviews & comments
          </button>
        </div>

        {tab === 'products' && (
          <div className="product-grid">
            {!products ? (
              Array.from({ length: 8 }).map((_, i) => <ProductSkeleton key={i} />)
            ) : products.length === 0 ? (
              <p className="muted">No products yet.</p>
            ) : (
              products.map((p) => <ProductCard key={p._id} product={p} />)
            )}
          </div>
        )}

        {tab === 'reviews' && (
          <div className="vp-reviews">
            <form className="vp-review-form card-lite" onSubmit={submitReview}>
              <h3><BadgeCheck size={18} /> Rate this seller</h3>
              <Stars value={rating} onChange={setRating} size={22} />
              <textarea
                rows={3}
                placeholder="Share your experience with this seller…"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                required
              />
              <div className="vp-review-actions">
                {!user && <span className="muted small">Sign in to post a live review.</span>}
                <button className="btn btn-primary" disabled={busy} type="submit">
                  {busy ? 'Posting…' : 'Post review'}
                </button>
              </div>
              {notice && <p className={`vp-notice ${notice.startsWith('Thanks') ? 'ok' : ''}`}>{notice}</p>}
            </form>

            <div className="vp-review-feed">
              <div className="vp-feed-head">
                <h3>Live comments</h3>
                <span className="live-dot">Live</span>
              </div>
              {reviews.length === 0 ? (
                <p className="muted">No reviews yet — be the first.</p>
              ) : (
                reviews.map((r) => (
                  <article key={r._id} className="vp-comment">
                    <div className="vp-comment-avatar">{(r.customer?.name || '?')[0]}</div>
                    <div>
                      <div className="vp-comment-top">
                        <strong>{r.customer?.name || 'Buyer'}</strong>
                        <Stars value={r.rating} size={14} />
                        <time>{formatDate?.(r.createdAt) || new Date(r.createdAt).toLocaleString()}</time>
                      </div>
                      {r.comment && <p>{r.comment}</p>}
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>
        )}

        <p className="vp-back"><Link to="/listings">← Continue browsing</Link></p>
      </div>
    </div>
  );
}
