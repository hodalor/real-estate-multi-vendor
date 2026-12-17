import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';

function SlideLink({ link, className, children }) {
  if (!link) return <div className={className}>{children}</div>;
  if (/^https?:\/\//i.test(link)) {
    return <a href={link} className={className} target="_blank" rel="noreferrer">{children}</a>;
  }
  return <Link to={link} className={className}>{children}</Link>;
}

export default function HeroCarousel({ carousel, fallback }) {
  const banners = (carousel?.banners || []).filter((b) => b.image && b.enabled !== false);
  const height = carousel?.heightPx || 560;
  const interval = carousel?.intervalMs || 5500;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setIndex(0);
  }, [banners.length]);

  useEffect(() => {
    if (paused || banners.length < 2) return undefined;
    const t = setInterval(() => setIndex((i) => (i + 1) % banners.length), interval);
    return () => clearInterval(t);
  }, [banners.length, interval, paused]);

  if (!banners.length) {
    return (
      <div className="home-hero" style={{ minHeight: height }}>
        <div className="home-hero-media" />
        <div className="container home-hero-inner">
          <div className="home-hero-brand">{fallback.eyebrow}</div>
          <h1>
            {fallback.title}{' '}
            <span className="text-gradient">{fallback.highlight}</span>
          </h1>
          <p>{fallback.subtitle}</p>
          <div className="home-hero-cta">
            <Link to="/listings" className="btn btn-primary btn-lg">
              Browse listings <ArrowRight size={18} />
            </Link>
            <Link to="/sell" className="btn btn-ghost-light btn-lg">List your property</Link>
          </div>
        </div>
      </div>
    );
  }

  const go = (dir, e) => {
    e?.preventDefault();
    e?.stopPropagation();
    setIndex((i) => (i + dir + banners.length) % banners.length);
  };
  const current = banners[index];

  return (
    <div
      className="hero-carousel home-hero-carousel"
      style={{ '--hero-h': `${height}px` }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {banners.map((b, i) => (
        <SlideLink
          key={b._id || i}
          link={b.link}
          className={`hero-slide ${i === index ? 'active' : ''}`}
        >
          <img src={b.image} alt={b.title || 'HeepHomes'} />
          {(b.title || b.subtitle || b.ctaLabel) && (
            <div className="hero-slide-copy">
              {b.title && <h2>{b.title}</h2>}
              {b.subtitle && <p>{b.subtitle}</p>}
              {b.ctaLabel && (
                <span className="btn btn-primary">
                  {b.ctaLabel} <ArrowRight size={16} />
                </span>
              )}
            </div>
          )}
        </SlideLink>
      ))}
      {banners.length > 1 && (
        <>
          <button type="button" className="hero-nav prev" onClick={(e) => go(-1, e)} aria-label="Previous banner">
            <ChevronLeft size={20} />
          </button>
          <button type="button" className="hero-nav next" onClick={(e) => go(1, e)} aria-label="Next banner">
            <ChevronRight size={20} />
          </button>
          <div className="hero-dots">
            {banners.map((_, i) => (
              <button
                key={i}
                type="button"
                className={i === index ? 'active' : ''}
                onClick={() => setIndex(i)}
                aria-label={`Banner ${i + 1}`}
              />
            ))}
          </div>
        </>
      )}
      <span className="sr-only">{current?.title}</span>
    </div>
  );
}
