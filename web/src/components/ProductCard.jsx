import { Link } from 'react-router-dom';
import { Bath, BedDouble, MessageCircle, Star } from 'lucide-react';
import { formatPrice, listingTypeLabel, FALLBACK_IMG } from '../lib/format';
import VendorBadge from './VendorBadge';

export function Rating({ value = 0, count }) {
  return (
    <span className="rating">
      <Star size={13} fill="currentColor" strokeWidth={0} />
      {value.toFixed(1)}
      {count !== undefined && <span className="muted">({count})</span>}
    </span>
  );
}

export default function ProductCard({ product }) {
  const unavailable = product.availability && !['available', 'under_offer'].includes(product.availability);
  const vendor = product.vendor;
  const beds = product.bedrooms ?? 0;
  const baths = product.bathrooms ?? 0;

  return (
    <article className={`pcard ${product.isBoosted ? 'pcard-boosted' : ''}`}>
      <Link to={`/listing/${product.slug}`} className="pcard-media">
        <img
          src={product.images?.[0] || FALLBACK_IMG}
          alt={product.name}
          loading="lazy"
          onError={(e) => (e.currentTarget.src = FALLBACK_IMG)}
        />
        <div className="pcard-tags">
          <span className="tag tag-listing">{listingTypeLabel(product)}</span>
          {product.propertyLabel && (
            <span className="tag tag-label">{String(product.propertyLabel).replace('_', ' ')}</span>
          )}
          {product.isFeatured && <span className="tag tag-boosted">Featured</span>}
          {product.isBoosted && <span className="tag tag-boosted">Boosted</span>}
          {product.discountPercent > 0 && <span className="tag tag-deal">-{product.discountPercent}%</span>}
        </div>
      </Link>
      <div className="pcard-body">
        <div className="pcard-meta">
          <span className="pcard-brand">{product.location?.city || product.brand || 'Ghana'}</span>
          {product.rating > 0 && <Rating value={product.rating} />}
        </div>
        <Link to={`/listing/${product.slug}`} className="pcard-title">{product.name}</Link>
        {(beds > 0 || baths > 0) && (
          <div className="pcard-facts">
            {beds > 0 && <span><BedDouble size={13} /> {beds} bed{beds === 1 ? '' : 's'}</span>}
            {baths > 0 && <span><Bath size={13} /> {baths} bath{baths === 1 ? '' : 's'}</span>}
          </div>
        )}
        {vendor?.shopName && (
          <Link to={`/vendors/${vendor.slug}`} className="pcard-vendor">
            {vendor.shopName} <VendorBadge badge={vendor.badge} size={12} />
          </Link>
        )}
        <div className="pcard-foot">
          <div className="price">
            <strong>{formatPrice(product.price, product)}</strong>
            {product.compareAtPrice > product.price && <s>{formatPrice(product.compareAtPrice, product)}</s>}
          </div>
          <Link
            to={`/listing/${product.slug}#inquire`}
            className="pcard-add"
            aria-label={`Inquire about ${product.name}`}
          >
            <MessageCircle size={17} />
          </Link>
        </div>
        {unavailable ? (
          <span className="stock-note out">{product.availability?.replace('_', ' ') || 'Unavailable'}</span>
        ) : product.availability === 'under_offer' ? (
          <span className="stock-note low">Under offer</span>
        ) : null}
      </div>
    </article>
  );
}

export function ProductSkeleton() {
  return (
    <div className="pcard skeleton-card">
      <div className="pcard-media skeleton" />
      <div className="pcard-body">
        <div className="skeleton line w40" />
        <div className="skeleton line" />
        <div className="skeleton line w60" />
      </div>
    </div>
  );
}
