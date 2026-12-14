import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ChevronRight, SlidersHorizontal, X, PackageSearch } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useCategories } from '../lib/useCategories';
import ProductCard, { ProductSkeleton } from '../components/ProductCard';
import LocationFields from '../components/LocationFields';
import { listingsPath, typePath } from '../lib/paths';

const SORTS = [
  ['newest', 'Newest'],
  ['popular', 'Most inquired'],
  ['price_asc', 'Price: low to high'],
  ['price_desc', 'Price: high to low'],
  ['rating', 'Top rated'],
];

export default function Shop() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const categories = useCategories();
  const [brands, setBrands] = useState([]);
  const [data, setData] = useState({ products: [], total: 0, pages: 0 });
  const [loading, setLoading] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [price, setPrice] = useState({ min: params.get('minPrice') || '', max: params.get('maxPrice') || '' });
  const [locDraft, setLocDraft] = useState({
    region: params.get('region') || '',
    city: params.get('city') || '',
    suburb: params.get('suburb') || '',
  });

  const category = categories.find((c) => c.slug === slug);
  const page = Number(params.get('page') || 1);
  const query = Object.fromEntries(params);

  useEffect(() => {
    api('/products/brands').then((d) => setBrands(d.brands)).catch(() => {});
  }, []);

  useEffect(() => {
    setLocDraft({
      region: params.get('region') || '',
      city: params.get('city') || '',
      suburb: params.get('suburb') || '',
    });
  }, [params]);

  useEffect(() => {
    setLoading(true);
    api('/products', { params: { ...query, category: slug, limit: 12 } })
      .then(setData)
      .catch(() => setData({ products: [], total: 0, pages: 0 }))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, params.toString()]);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in patch)) next.delete('page');
    setParams(next);
  };

  const applyLocation = (e) => {
    e?.preventDefault?.();
    update({
      region: locDraft.region,
      city: locDraft.city.trim(),
      suburb: locDraft.suburb.trim(),
    });
  };

  const title = params.get('q')
    ? `Results for “${params.get('q')}”`
    : category?.name || (params.get('featured') ? 'Featured properties' : 'Browse properties');

  const activeChips = [
    params.get('brand') && ['brand', params.get('brand')],
    params.get('listingType') && ['listingType', params.get('listingType') === 'rent' ? 'For rent' : 'For sale'],
    params.get('region') && ['region', params.get('region')],
    params.get('city') && ['city', params.get('city')],
    params.get('suburb') && ['suburb', params.get('suburb')],
    params.get('inStock') && ['inStock', 'Available'],
    (params.get('minPrice') || params.get('maxPrice')) && ['price', `GH₵${params.get('minPrice') || 0} – ${params.get('maxPrice') || '∞'}`],
  ].filter(Boolean);

  return (
    <div className="container shop">
      <nav className="crumbs">
        <Link to="/">Home</Link>
        <ChevronRight size={14} />
        <span>{title}</span>
      </nav>

      <div className="shop-head">
        <div>
          <h1>{title}</h1>
          <p className="muted">{loading ? 'Loading…' : `${data.total} propert${data.total === 1 ? 'y' : 'ies'}`}</p>
        </div>
        <form className="shop-location-bar" onSubmit={applyLocation}>
          <LocationFields
            allowEmptyRegion
            showSuburb
            region={locDraft.region}
            city={locDraft.city}
            suburb={locDraft.suburb}
            onChange={({ region, city, suburb }) => setLocDraft({ region, city, suburb: suburb || '' })}
            labels={{ regionPlaceholder: 'All regions', cityPlaceholder: 'City / town' }}
          />
          <div className="chips">
            {[['sale', 'Sale'], ['rent', 'Rent']].map(([v, l]) => (
              <button
                key={v}
                type="button"
                className={`chip ${params.get('listingType') === v ? 'active' : ''}`}
                onClick={() => update({ listingType: params.get('listingType') === v ? '' : v })}
              >
                {l}
              </button>
            ))}
          </div>
          <button type="submit" className="btn btn-dark btn-sm">Apply</button>
        </form>
        <div className="shop-tools">
          <Link to={`/map${params.toString() ? `?${params}` : ''}`} className="btn btn-outline btn-sm">Map</Link>
          {user && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={async () => {
                try {
                  await api('/saved-searches', {
                    method: 'POST',
                    body: {
                      name: title,
                      query: {
                        q: params.get('q') || undefined,
                        region: params.get('region') || undefined,
                        city: params.get('city') || undefined,
                        suburb: params.get('suburb') || undefined,
                        listingType: params.get('listingType') || undefined,
                        category: slug || undefined,
                        minPrice: params.get('minPrice') ? Number(params.get('minPrice')) : undefined,
                        maxPrice: params.get('maxPrice') ? Number(params.get('maxPrice')) : undefined,
                        bedrooms: params.get('bedrooms') ? Number(params.get('bedrooms')) : undefined,
                      },
                    },
                  });
                  alert('Search saved. We will email you when a matching home is listed.');
                } catch (e) {
                  alert(e.message);
                }
              }}
            >
              Save search
            </button>
          )}
          <button className="btn btn-outline btn-sm show-md" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal size={16} /> Filters
          </button>
          <select value={params.get('sort') || 'newest'} onChange={(e) => update({ sort: e.target.value })} className="select">
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>

      <div className="shop-layout">
        <aside className={`filters ${filtersOpen ? 'open' : ''}`}>
          <div className="filters-head show-md">
            <strong>Filters</strong>
            <button className="icon-btn" onClick={() => setFiltersOpen(false)}><X size={20} /></button>
          </div>

          <div className="filter-group">
            <h4>Property type</h4>
            <Link to={{ pathname: listingsPath, search: params.get('q') ? `?q=${params.get('q')}` : '' }} className={`filter-link ${!slug ? 'active' : ''}`}>
              All types
            </Link>
            {categories.map((c) => (
              <Link key={c._id} to={typePath(c.slug)} className={`filter-link ${slug === c.slug ? 'active' : ''}`}>
                {c.name}
                <span>{c.productCount}</span>
              </Link>
            ))}
          </div>

          <div className="filter-group">
            <h4>Listing</h4>
            <div className="chips">
              {[['sale', 'For sale'], ['rent', 'For rent']].map(([v, l]) => (
                <button
                  key={v}
                  className={`chip ${params.get('listingType') === v ? 'active' : ''}`}
                  onClick={() => update({ listingType: params.get('listingType') === v ? '' : v })}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-group">
            <h4>Price (GH₵)</h4>
            <form
              className="price-range"
              onSubmit={(e) => {
                e.preventDefault();
                update({ minPrice: price.min, maxPrice: price.max });
                setFiltersOpen(false);
              }}
            >
              <input type="number" min="0" placeholder="Min" value={price.min} onChange={(e) => setPrice({ ...price, min: e.target.value })} />
              <span>–</span>
              <input type="number" min="0" placeholder="Max" value={price.max} onChange={(e) => setPrice({ ...price, max: e.target.value })} />
              <button className="btn btn-dark btn-sm">Go</button>
            </form>
          </div>

          {brands.length > 0 && (
            <div className="filter-group">
              <h4>Developer / estate</h4>
              <div className="chips">
                {brands.map((b) => (
                  <button
                    key={b}
                    className={`chip ${params.get('brand') === b ? 'active' : ''}`}
                    onClick={() => update({ brand: params.get('brand') === b ? '' : b })}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="check">
            <input type="checkbox" checked={params.get('inStock') === 'true'} onChange={(e) => update({ inStock: e.target.checked ? 'true' : '' })} />
            <span>Available only</span>
          </label>
        </aside>

        <div className="shop-results">
          {activeChips.length > 0 && (
            <div className="active-filters">
              {activeChips.map(([key, label]) => (
                <button
                  key={key}
                  className="chip active"
                  onClick={() => update(key === 'price' ? { minPrice: '', maxPrice: '' } : { [key]: '' })}
                >
                  {label} <X size={13} />
                </button>
              ))}
              <button className="link-btn" onClick={() => setParams(params.get('q') ? { q: params.get('q') } : {})}>
                Clear all
              </button>
            </div>
          )}

          {!loading && data.products.length === 0 ? (
            <div className="empty">
              <PackageSearch size={44} strokeWidth={1.4} />
              <h3>No properties found</h3>
              <p className="muted">Try a different search or remove some filters.</p>
              <Link to={listingsPath} className="btn btn-primary">Browse all listings</Link>
            </div>
          ) : (
            <div className="product-grid cols-3">
              {loading
                ? Array.from({ length: 6 }, (_, i) => <ProductSkeleton key={i} />)
                : data.products.map((p) => <ProductCard key={p._id} product={p} />)}
            </div>
          )}

          {data.pages > 1 && (
            <div className="pagination">
              {Array.from({ length: data.pages }, (_, i) => i + 1).map((n) => (
                <button key={n} className={n === page ? 'active' : ''} onClick={() => update({ page: n > 1 ? n : '' })}>
                  {n}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
