import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bath,
  BedDouble,
  Car,
  Check,
  ChevronRight,
  ExternalLink,
  Flag,
  Heart,
  MapPin,
  Maximize2,
  MessageCircle,
  Phone,
  Scale,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useCompare } from '../context/CompareContext';
import { formatPrice, listingTypeLabel, FALLBACK_IMG } from '../lib/format';
import { listingPath, listingsPath, typePath } from '../lib/paths';
import { telHref, whatsappHref } from '../lib/phone';
import ProductCard, { Rating } from '../components/ProductCard';

const REPORT_REASONS = [
  ['fake_listing', 'Fake listing'],
  ['wrong_price', 'Wrong price'],
  ['already_sold', 'Already sold / rented'],
  ['wrong_location', 'Wrong location'],
  ['scam', 'Scam / fraud'],
  ['duplicate', 'Duplicate'],
  ['offensive', 'Offensive'],
  ['other', 'Other'],
];

function upsertMeta(attr, key, content) {
  if (!content) return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel, href) {
  if (!href) return;
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function videoEmbedUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      return `https://www.youtube.com/embed/${u.pathname.slice(1)}`;
    }
    if (u.hostname.includes('youtube.com')) {
      const id = u.searchParams.get('v');
      if (id) return `https://www.youtube.com/embed/${id}`;
      if (u.pathname.startsWith('/embed/')) return url;
    }
    if (u.hostname.includes('vimeo.com')) {
      const id = u.pathname.split('/').filter(Boolean).pop();
      if (id) return `https://player.vimeo.com/video/${id}`;
    }
  } catch {
    return '';
  }
  return '';
}

export default function ProductDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const compare = useCompare();
  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [error, setError] = useState('');
  const [active, setActive] = useState(0);
  const [tab, setTab] = useState('overview');
  const [saved, setSaved] = useState(false);
  const [inquiry, setInquiry] = useState({ message: '', phone: '', email: '', preferredViewingAt: '', offerAmount: '' });
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState('');
  const [formError, setFormError] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [report, setReport] = useState({ reason: 'fake_listing', details: '' });
  const [reportOk, setReportOk] = useState('');

  const toggleWish = async () => {
    if (!user) {
      navigate('/login', { state: { from: listingPath(slug) } });
      return;
    }
    try {
      if (saved) {
        await api(`/wishlist/${product._id}`, { method: 'DELETE' });
        setSaved(false);
      } else {
        await api(`/wishlist/${product._id}`, { method: 'POST' });
        setSaved(true);
      }
    } catch (e) {
      alert(e.message);
    }
  };

  useEffect(() => {
    setProduct(null);
    setError('');
    setActive(0);
    setTab('overview');
    setOk('');
    setFormError('');
    api(`/products/${slug}`)
      .then((d) => {
        setProduct(d.product);
        setRelated(d.related);
      })
      .catch((e) => setError(e.message));
  }, [slug]);

  useEffect(() => {
    if (!user) return;
    setInquiry((f) => ({
      ...f,
      phone: f.phone || user.phone || '',
      email: f.email || user.email || '',
    }));
  }, [user]);

  useEffect(() => {
    if (!product) return;
    const seo = product.seo || {};
    const title = seo.title || product.name || 'HeepHomes';
    const description =
      seo.description ||
      String(product.description || '')
        .replace(/<[^>]+>/g, '')
        .slice(0, 160) ||
      'Property listing on HeepHomes';
    const image = seo.ogImage || product.images?.[0] || '';
    const url = seo.canonicalUrl || window.location.href;

    document.title = title;
    upsertMeta('name', 'description', description);
    if (seo.keywords) upsertMeta('name', 'keywords', seo.keywords);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:url', url);
    if (image) upsertMeta('property', 'og:image', image);
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    if (image) upsertMeta('name', 'twitter:image', image);
    if (seo.canonicalUrl) upsertLink('canonical', seo.canonicalUrl);
    else upsertLink('canonical', window.location.href);

    // JSON-LD for SEO (RealEstateListing)
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'RealEstateListing',
      name: product.name,
      description,
      url,
      image: product.images?.length ? product.images : undefined,
      datePosted: product.createdAt,
      offers: product.priceOnCall
        ? undefined
        : {
            '@type': 'Offer',
            price: product.price,
            priceCurrency: 'GHS',
            availability:
              product.availability === 'available'
                ? 'https://schema.org/InStock'
                : 'https://schema.org/SoldOut',
          },
      address: {
        '@type': 'PostalAddress',
        streetAddress: product.address || product.mapAddress || undefined,
        addressLocality: product.location?.city || undefined,
        addressRegion: product.location?.region || undefined,
        postalCode: product.zip || undefined,
        addressCountry: product.country || 'GH',
      },
      geo:
        product.location?.lat != null && product.location?.lng != null
          ? {
              '@type': 'GeoCoordinates',
              latitude: product.location.lat,
              longitude: product.location.lng,
            }
          : undefined,
      numberOfRooms: product.rooms || undefined,
      numberOfBedrooms: product.bedrooms || undefined,
      numberOfBathroomsTotal: product.bathrooms || undefined,
      floorSize: product.areaSqm
        ? { '@type': 'QuantitativeValue', value: product.areaSqm, unitCode: 'MTK' }
        : undefined,
    };
    let script = document.getElementById('nh-jsonld');
    if (!script) {
      script = document.createElement('script');
      script.id = 'nh-jsonld';
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(jsonLd);

    return () => {
      document.title = 'HeepHomes — Homes for sale & rent';
      const s = document.getElementById('nh-jsonld');
      if (s) s.remove();
    };
  }, [product]);

  const submitInquiry = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login', { state: { from: listingPath(slug) } });
      return;
    }
    setBusy(true);
    setFormError('');
    setOk('');
    try {
      if (!inquiry.preferredViewingAt) {
        throw new Error('Choose a viewing date and time');
      }
      const body = {
        product: product._id,
        message: inquiry.message.trim(),
        phone: inquiry.phone.trim(),
        email: inquiry.email.trim(),
        preferredViewingAt: inquiry.preferredViewingAt,
      };
      if (inquiry.offerAmount !== '' && inquiry.offerAmount != null) {
        body.offerAmount = Number(inquiry.offerAmount);
      }
      await api('/inquiries', { method: 'POST', body });
      setOk('Viewing requested. The owner will accept or decline based on availability.');
      setInquiry((f) => ({ ...f, message: '', preferredViewingAt: '', offerAmount: '' }));
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <div className="container empty">
        <h3>{error}</h3>
        <Link to={listingsPath} className="btn btn-primary">Browse listings</Link>
      </div>
    );
  }
  if (!product) return <div className="container pdp-skeleton"><div className="skeleton" /><div className="skeleton" /></div>;

  const images = product.images?.length ? product.images : [FALLBACK_IMG];
  const unavailable = product.availability && !['available', 'under_offer'].includes(product.availability);
  const beds = product.bedrooms ?? 0;
  const baths = product.bathrooms ?? 0;
  const embed = videoEmbedUrl(product.videoUrl);
  const lat = product.location?.lat;
  const lng = product.location?.lng;
  const hasMap = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
  const amenities = Array.isArray(product.amenities) ? product.amenities : [];
  const floorPlans = Array.isArray(product.floorPlans) ? product.floorPlans : [];
  const nearby = Array.isArray(product.nearbyPlaces) ? product.nearbyPlaces : [];
  const additional = Array.isArray(product.additionalFields) ? product.additionalFields : [];
  const tabs = ['overview', 'features', 'media', 'location', 'details'].filter((t) => {
    if (t === 'features') return amenities.length > 0;
    if (t === 'media') return Boolean(product.videoUrl || product.virtualTourUrl || floorPlans.length);
    if (t === 'location') return hasMap || nearby.length > 0 || product.mapAddress || product.address;
    return true;
  });
  const activeTab = tabs.includes(tab) ? tab : 'overview';

  return (
    <div className="container pdp">
      <nav className="crumbs">
        <Link to="/">Home</Link>
        <ChevronRight size={14} />
        {product.category && (
          <>
            <Link to={typePath(product.category.slug)}>{product.category.name}</Link>
            <ChevronRight size={14} />
          </>
        )}
        <span>{product.name}</span>
      </nav>

      <div className="pdp-grid">
        <div className="gallery">
          <div className="gallery-main">
            <img src={images[active]} alt={product.name} onError={(e) => (e.currentTarget.src = FALLBACK_IMG)} />
            <span className="tag tag-listing">{listingTypeLabel(product)}</span>
            {product.propertyLabel && (
              <span className="tag tag-property-label">{String(product.propertyLabel).replace('_', ' ')}</span>
            )}
          </div>
          {images.length > 1 && (
            <div className="gallery-thumbs">
              {images.map((src, i) => (
                <button key={`${src}-${i}`} type="button" className={i === active ? 'active' : ''} onClick={() => setActive(i)}>
                  <img src={src} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pdp-info">
          <div className="pdp-brand">
            <span>{product.location?.city || product.brand || 'Property'}</span>
            {product.availability === 'under_offer' && <span className="tag">Under offer</span>}
          </div>
          <h1>{product.name}</h1>
          {product.rating > 0 && (
            <div className="pdp-rating">
              <Rating value={product.rating} count={product.reviewCount} />
            </div>
          )}

          <div className="pdp-price">
            <strong>{formatPrice(product.price, product)}</strong>
            {!product.priceOnCall && product.compareAtPrice > product.price && (
              <>
                <s>{formatPrice(product.compareAtPrice, product)}</s>
                <span className="save">Save {formatPrice(product.compareAtPrice - product.price)}</span>
              </>
            )}
          </div>

          <div className="pcard-facts pdp-facts">
            {beds > 0 && <span><BedDouble size={16} /> {beds} bed{beds === 1 ? '' : 's'}</span>}
            {baths > 0 && <span><Bath size={16} /> {baths} bath{baths === 1 ? '' : 's'}</span>}
            {(product.garages > 0 || product.parkingSpaces > 0) && (
              <span><Car size={16} /> {product.garages || product.parkingSpaces} park</span>
            )}
            {product.areaSqm > 0 && <span><Maximize2 size={16} /> {product.areaSqm} m²</span>}
            {(product.location?.suburb || product.address) && (
              <span><MapPin size={16} /> {product.location?.suburb || product.address}</span>
            )}
          </div>

          {product.highlights?.length > 0 && (
            <ul className="highlights">
              {product.highlights.map((h) => (
                <li key={h}><Check size={16} /> {h}</li>
              ))}
            </ul>
          )}

          <div className={`stock ${unavailable ? 'out' : product.availability === 'under_offer' ? 'low' : ''}`}>
            <span className="dot" />
            {unavailable
              ? (product.availability || 'Unavailable').replace('_', ' ')
              : product.availability === 'under_offer'
                ? 'Under offer — inquiries still welcome'
                : 'Available for viewing'}
          </div>

          <div className="buy-row contact-row">
            {telHref(product.vendor?.phone) && (
              <a className="btn btn-primary" href={telHref(product.vendor.phone)}>
                <Phone size={18} /> Call
              </a>
            )}
            {whatsappHref(product.vendor?.whatsapp || product.vendor?.phone) && (
              <a
                className="btn btn-outline"
                href={whatsappHref(
                  product.vendor?.whatsapp || product.vendor?.phone,
                  `Hi, I saw ${product.name} on HeepHomes and would like to know more.`
                )}
                target="_blank"
                rel="noreferrer"
              >
                WhatsApp
              </a>
            )}
            <button
              type="button"
              className="btn btn-outline"
              onClick={async () => {
                if (!user) {
                  navigate('/login', { state: { from: listingPath(slug) } });
                  return;
                }
                try {
                  const d = await api('/chats', { method: 'POST', body: { product: product._id } });
                  navigate(`/inbox/${d.conversation._id}`);
                } catch (err) {
                  alert(err.message);
                }
              }}
            >
              <MessageCircle size={18} /> Message
            </button>
            <a href="#inquire" className="btn btn-outline">
              <MessageCircle size={18} /> Book viewing
            </a>
          </div>
          <div className="buy-row">
            <button type="button" className={`btn btn-outline ${saved ? 'active' : ''}`} onClick={toggleWish} aria-label="Save property">
              <Heart size={18} fill={saved ? 'currentColor' : 'none'} /> Saved
            </button>
            <button
              type="button"
              className={`btn btn-outline ${compare.has(product._id) ? 'active' : ''}`}
              onClick={() => {
                if (!compare.has(product._id) && compare.count >= compare.max) {
                  alert('Compare up to 3 listings. Remove one first.');
                  return;
                }
                compare.toggle(product._id);
              }}
            >
              <Scale size={16} /> {compare.has(product._id) ? 'In compare' : 'Compare'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={async () => {
                const url = window.location.href;
                try {
                  if (navigator.share) await navigator.share({ title: product.name, url });
                  else {
                    await navigator.clipboard.writeText(url);
                    alert('Link copied');
                  }
                } catch {
                  /* user cancelled share */
                }
              }}
            >
              <Share2 size={16} /> Share
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                if (!user) {
                  navigate('/login', { state: { from: listingPath(slug) } });
                  return;
                }
                setReportOpen(true);
              }}
            >
              <Flag size={16} /> Report
            </button>
          </div>
          {reportOk && <div className="alert ok">{reportOk}</div>}
          {reportOpen && (
            <form
              className="card"
              style={{ marginTop: 8 }}
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const d = await api('/reports', {
                    method: 'POST',
                    body: { product: product._id, reason: report.reason, details: report.details },
                  });
                  setReportOk(d.message || 'Report sent');
                  setReportOpen(false);
                } catch (err) {
                  alert(err.message);
                }
              }}
            >
              <h3>Report this listing</h3>
              <label className="field">
                <span>Reason</span>
                <select value={report.reason} onChange={(e) => setReport({ ...report, reason: e.target.value })}>
                  {REPORT_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Details</span>
                <textarea rows={3} value={report.details} onChange={(e) => setReport({ ...report, details: e.target.value })} />
              </label>
              <div className="buy-row">
                <button className="btn btn-primary" type="submit">Send report</button>
                <button type="button" className="btn btn-outline" onClick={() => setReportOpen(false)}>Cancel</button>
              </div>
            </form>
          )}

          <div className="assurance">
            <div><ShieldCheck size={18} /><span><strong>Moderated listings</strong> on HeepHomes</span></div>
            <div><MessageCircle size={18} /><span><strong>Owner confirms</strong> if they are free that day</span></div>
          </div>

          <div id="inquire" className="card" style={{ marginTop: 8 }}>
            <h3><MessageCircle size={18} /> Book a viewing</h3>
            <p className="muted small">Pick a date and time. The owner or agency will accept or decline based on availability.</p>
            {formError && <div className="alert">{formError}</div>}
            {ok && <div className="alert ok">{ok}</div>}
            <form className="inquire-form" onSubmit={submitInquiry}>
              <label className="field">
                <span>Viewing date &amp; time</span>
                <input
                  required
                  type="datetime-local"
                  value={inquiry.preferredViewingAt}
                  onChange={(e) => setInquiry({ ...inquiry, preferredViewingAt: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Message <em>(optional)</em></span>
                <textarea
                  rows={3}
                  placeholder="Anything the owner should know…"
                  value={inquiry.message}
                  onChange={(e) => setInquiry({ ...inquiry, message: e.target.value })}
                />
              </label>
              <div className="form-row">
                <label className="field">
                  <span>Phone</span>
                  <input required value={inquiry.phone} onChange={(e) => setInquiry({ ...inquiry, phone: e.target.value })} />
                </label>
                <label className="field">
                  <span>Email</span>
                  <input required type="email" value={inquiry.email} onChange={(e) => setInquiry({ ...inquiry, email: e.target.value })} />
                </label>
              </div>
              <label className="field">
                <span>Offer amount <em>(optional)</em></span>
                <input
                  type="number"
                  min="0"
                  placeholder="GH₵"
                  value={inquiry.offerAmount}
                  onChange={(e) => setInquiry({ ...inquiry, offerAmount: e.target.value })}
                />
              </label>
              <button className="btn btn-primary btn-lg" disabled={busy || unavailable}>
                {busy ? 'Sending…' : 'Request viewing'}
              </button>
              {!user && <p className="muted small">You&apos;ll be asked to sign in before booking.</p>}
            </form>
          </div>
        </div>
      </div>

      <div className="pdp-tabs">
        <div className="tabs">
          {tabs.map((t) => (
            <button key={t} type="button" className={activeTab === t ? 'active' : ''} onClick={() => setTab(t)}>
              {t === 'overview' ? 'Overview'
                : t === 'features' ? 'Features'
                  : t === 'media' ? 'Media'
                    : t === 'location' ? 'Location'
                      : 'Details'}
            </button>
          ))}
        </div>

        {activeTab === 'overview' && (
          <div className="pdp-overview">
            <p className="pdp-desc">{product.description || 'No description yet.'}</p>
            {product.content && <div className="pdp-content">{product.content}</div>}
            {product.highlights?.length > 0 && (
              <ul className="pdp-highlights">
                {product.highlights.map((h) => <li key={h}>{h}</li>)}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'features' && (
          <div className="feature-grid feature-grid-display">
            {amenities.map((a) => (
              <div key={a} className="feature-pill">
                <Check size={16} /> {a}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'media' && (
          <div className="pdp-media stack">
            {embed && (
              <div className="media-embed">
                <h4>Video</h4>
                <div className="embed-frame">
                  <iframe title="Property video" src={embed} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
                </div>
              </div>
            )}
            {!embed && product.videoUrl && (
              <p><a className="link-btn" href={product.videoUrl} target="_blank" rel="noreferrer">Watch video <ExternalLink size={14} /></a></p>
            )}
            {product.virtualTourUrl && (
              <div className="media-embed">
                <h4>Virtual tour</h4>
                <div className="embed-frame">
                  <iframe title="Virtual tour" src={product.virtualTourUrl} allowFullScreen />
                </div>
                <a className="link-btn" href={product.virtualTourUrl} target="_blank" rel="noreferrer">Open tour <ExternalLink size={14} /></a>
              </div>
            )}
            {floorPlans.length > 0 && (
              <div className="floor-plans">
                <h4>Floor plans</h4>
                <div className="floor-plans-grid">
                  {floorPlans.map((fp, i) => (
                    <article key={fp._id || `${fp.title}-${i}`} className="floor-plan-card">
                      {fp.image && <img src={fp.image} alt={fp.title || 'Floor plan'} />}
                      <div>
                        <strong>{fp.title || `Plan ${i + 1}`}</strong>
                        {fp.description && <p className="muted small">{fp.description}</p>}
                        <div className="floor-plan-meta muted small">
                          {fp.sizeSqm != null && fp.sizeSqm !== '' && <span>{fp.sizeSqm} m²</span>}
                          {fp.bedrooms != null && fp.bedrooms !== '' && <span>{fp.bedrooms} bed</span>}
                          {fp.bathrooms != null && fp.bathrooms !== '' && <span>{fp.bathrooms} bath</span>}
                          {fp.price != null && fp.price !== '' && <span>{formatPrice(fp.price)}</span>}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'location' && (
          <div className="pdp-location stack">
            {(product.mapAddress || product.address) && (
              <p className="muted"><MapPin size={16} style={{ verticalAlign: 'middle' }} /> {product.mapAddress || product.address}</p>
            )}
            {hasMap && (
              <div className="map-embed">
                <iframe
                  title="Property map"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${Number(lng) - 0.01}%2C${Number(lat) - 0.01}%2C${Number(lng) + 0.01}%2C${Number(lat) + 0.01}&layer=mapnik&marker=${Number(lat)}%2C${Number(lng)}`}
                />
                <a
                  className="link-btn"
                  href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  View larger map <ExternalLink size={14} />
                </a>
              </div>
            )}
            {nearby.length > 0 && (
              <div>
                <h4>Nearby places</h4>
                <ul className="nearby-list">
                  {nearby.map((place, i) => (
                    <li key={`${place.name}-${i}`}>
                      <strong>{place.name}</strong>
                      <span className="muted small">
                        {place.type}
                        {place.distanceKm != null && place.distanceKm !== '' ? ` · ${place.distanceKm} km` : ''}
                        {place.durationMin != null && place.durationMin !== '' ? ` · ${place.durationMin} min` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {activeTab === 'details' && (() => {
          const detailRows = [
            product.rooms > 0 && ['Rooms', product.rooms],
            product.toilets > 0 && ['Toilets', product.toilets],
            product.floors != null && product.floors !== '' && ['Floors', product.floors],
            product.unitFloor != null && product.unitFloor !== '' && ['Unit floor', product.unitFloor],
            product.landSizeSqm > 0 && ['Land size', `${product.landSizeSqm} m²`],
            product.yearBuilt > 0 && ['Year built', product.yearBuilt],
            product.furnishing && product.furnishing !== 'na' && ['Furnishing', product.furnishing.replace('_', ' ')],
            product.energyClass && ['Energy class', product.energyClass],
            product.energyIndex && ['Energy index', product.energyIndex],
            product.garageSizeSqm > 0 && ['Garage size', `${product.garageSizeSqm} m²`],
            product.zip && ['ZIP', product.zip],
            product.country && ['Country', product.country],
            ...(product.specs || []).map((s) => [s.key, s.value]),
            ...additional.map((f) => [f.label, f.value]),
          ].filter(Boolean);
          const docs = Array.isArray(product.documents) ? product.documents : [];
          return (
            <div>
              {detailRows.length > 0 ? (
                <table className="specs">
                  <tbody>
                    {detailRows.map(([key, value], i) => (
                      <tr key={`${key}-${i}`}><th>{key}</th><td>{value}</td></tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="muted">No extra details listed for this property yet.</p>
              )}
              {docs.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <h4>Documents</h4>
                  <ul className="nearby-list">
                    {docs.map((d, i) => (
                      <li key={`${d.label}-${i}`}>
                        <a className="link-btn" href={d.url} target="_blank" rel="noreferrer">{d.label || 'Document'} <ExternalLink size={14} /></a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {related.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Similar properties</h2></div>
          <div className="product-grid">
            {related.slice(0, 4).map((p) => <ProductCard key={p._id} product={p} />)}
          </div>
        </section>
      )}
    </div>
  );
}
