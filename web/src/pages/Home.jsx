import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Headset, MapPin, ShieldCheck, Home as HomeIcon } from 'lucide-react';
import { api } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import ProductCard, { ProductSkeleton } from '../components/ProductCard';
import { formatPrice, FALLBACK_IMG } from '../lib/format';

function Section({ title, subtitle, link, children }) {
  return (
    <section className="section">
      <div className="section-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        {link && (
          <Link to={link} className="link-arrow">
            View all <ArrowRight size={16} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function Grid({ products, loading, count = 8 }) {
  return (
    <div className="product-grid">
      {loading
        ? Array.from({ length: count }, (_, i) => <ProductSkeleton key={i} />)
        : products.map((p) => <ProductCard key={p._id} product={p} />)}
    </div>
  );
}

export default function Home() {
  const { settings } = useSettings();
  const heroCopy = settings.content.hero || {};
  const [featured, setFeatured] = useState([]);
  const [latest, setLatest] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api('/products', { params: { featured: true, limit: 8 } }),
      api('/products', { params: { limit: 8, sort: 'newest' } }),
    ])
      .then(([f, l]) => {
        setFeatured(f.products);
        setLatest(l.products);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const hero = featured[0] || latest[0];
  const siteName = settings.branding?.siteName || 'NovaHomes';

  return (
    <div className="home">
      {settings.apps?.maintenanceMode && (
        <div className="container">
          <div className="alert">{settings.apps.maintenanceMessage || 'NovaHomes is temporarily unavailable.'}</div>
        </div>
      )}

      <section className="home-hero">
        <div className="home-hero-media" aria-hidden={!hero}>
          {hero?.images?.[0] ? (
            <img src={hero.images[0]} alt="" onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} />
          ) : null}
        </div>
        <div className="container home-hero-inner">
          <div className="home-hero-brand">{siteName}</div>
          <h1>
            {heroCopy.title || 'Find your next home.'}{' '}
            <span className="text-gradient">{heroCopy.highlight || 'Sale or rent.'}</span>
          </h1>
          <p>
            {heroCopy.subtitle
              || 'Browse verified listings from home owners and agencies across Ghana. Save favourites and inquire in one tap.'}
          </p>
          <div className="home-hero-cta">
            <Link to="/listings" className="btn btn-primary btn-lg">Browse listings</Link>
            <Link to="/sell" className="btn btn-ghost-light btn-lg">List your property</Link>
          </div>
          {hero && (
            <Link to={`/listing/${hero.slug}`} className="muted small" style={{ color: 'rgba(255,255,255,0.7)' }}>
              Featured: {hero.name} · {formatPrice(hero.price, hero)}
            </Link>
          )}
        </div>
      </section>

      <section className="container perks">
        {[
          [MapPin, 'Nationwide coverage', 'Homes in Accra, Kumasi and beyond'],
          [ShieldCheck, 'Moderated listings', 'Every listing can require approval'],
          [BadgeCheck, 'Owners & agencies', 'Apply once, list when approved'],
          [Headset, 'Human support', 'Talk to us about viewings and offers'],
        ].map(([Icon, title, text]) => (
          <div className="perk" key={title}>
            <span className="perk-icon"><Icon size={20} /></span>
            <div>
              <strong>{title}</strong>
              <p>{text}</p>
            </div>
          </div>
        ))}
      </section>

      <div className="container">
        {error && <div className="alert">Couldn&apos;t load properties: {error}. Is the API running?</div>}

        <Section title="Featured properties" subtitle={`Hand-picked by the ${siteName} team`} link="/listings?featured=true">
          <Grid products={featured} loading={loading} />
        </Section>

        <Section title="Just listed" subtitle="Fresh homes from owners and agencies" link="/listings">
          <Grid products={latest} loading={loading} />
        </Section>

        <section className="home-owners-cta">
          <div>
            <h2>Home owners & agencies</h2>
            <p>List a property on {siteName}. Applications are reviewed before you can publish listings.</p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/sell" className="btn btn-primary btn-lg">
              <HomeIcon size={18} /> Apply to list
            </Link>
            <Link to="/listings" className="btn btn-ghost-light btn-lg">Browse homes</Link>
          </div>
        </section>

        <section className="newsletter">
          <div>
            <h2>New homes in your inbox</h2>
            <p>Join {siteName} for fresh listings and viewing tips. No spam, ever.</p>
          </div>
          <form onSubmit={(e) => e.preventDefault()}>
            <input type="email" placeholder="Your email address" required />
            <button className="btn btn-primary">Subscribe</button>
          </form>
        </section>
      </div>
    </div>
  );
}
