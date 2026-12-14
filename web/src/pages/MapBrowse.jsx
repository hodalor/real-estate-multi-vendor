import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { api } from '../lib/api';
import { formatPrice, listingTypeLabel, FALLBACK_IMG } from '../lib/format';
import { listingPath, listingsPath } from '../lib/paths';
import LocationFields from '../components/LocationFields';
import { coordsForLocation } from '../lib/ghanaLocations';

const GHANA_BOUNDS = [[4.5, -3.35], [11.25, 1.25]];
const GHANA_CENTER = [7.95, -1.02];

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  return new Promise((resolve, reject) => {
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.onload = () => resolve(window.L);
    script.onerror = reject;
    document.body.appendChild(script);
  });
}

export default function MapBrowse() {
  const [params, setParams] = useSearchParams();
  const [pins, setPins] = useState([]);
  const [active, setActive] = useState(null);
  const [loc, setLoc] = useState({
    region: params.get('region') || '',
    city: params.get('city') || '',
    suburb: params.get('suburb') || '',
  });
  const mapEl = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    setLoc({
      region: params.get('region') || '',
      city: params.get('city') || '',
      suburb: params.get('suburb') || '',
    });
  }, [params]);

  useEffect(() => {
    api('/products/map', {
      params: {
        q: params.get('q') || undefined,
        listingType: params.get('listingType') || undefined,
        region: params.get('region') || undefined,
        city: params.get('city') || undefined,
        suburb: params.get('suburb') || undefined,
        limit: 200,
      },
    })
      .then((d) => setPins(d.products || []))
      .catch(() => setPins([]));
  }, [params]);

  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then((L) => {
      if (cancelled || !mapEl.current) return;
      if (!mapRef.current) {
        mapRef.current = L.map(mapEl.current, {
          maxBounds: GHANA_BOUNDS,
          maxBoundsViscosity: 0.8,
        }).setView(GHANA_CENTER, 7);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap',
        }).addTo(mapRef.current);
      }
      const map = mapRef.current;
      map.invalidateSize();
      map.eachLayer((layer) => {
        if (layer instanceof L.Marker) map.removeLayer(layer);
      });
      const bounds = [];
      pins.forEach((p) => {
        let lat = Number(p.location?.lat);
        let lng = Number(p.location?.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          const c = coordsForLocation(p.location || {});
          lat = c.lat;
          lng = c.lng;
        }
        bounds.push([lat, lng]);
        const marker = L.marker([lat, lng]).addTo(map);
        marker.on('click', () => setActive(p));
        marker.bindTooltip(p.name);
      });
      if (bounds.length) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
      else {
        const focus = coordsForLocation(loc);
        map.setView([focus.lat, focus.lng], loc.city ? 11 : loc.region ? 8 : 7);
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [pins, loc]);

  const applyLoc = (e) => {
    e.preventDefault();
    const next = new URLSearchParams(params);
    ['region', 'city', 'suburb'].forEach((k) => (loc[k] ? next.set(k, loc[k]) : next.delete(k)));
    setParams(next);
  };

  const listHref = `${listingsPath}${params.toString() ? `?${params}` : ''}`;

  return (
    <div className="map-browse">
      <aside className="map-browse-side">
        <h1>Map</h1>
        <p className="muted small">{pins.length} listing{pins.length === 1 ? '' : 's'} with a pin</p>
        <form onSubmit={applyLoc} className="stack" style={{ gap: 10 }}>
          <LocationFields
            allowEmptyRegion
            showSuburb
            region={loc.region}
            city={loc.city}
            suburb={loc.suburb}
            onChange={({ region, city, suburb }) => setLoc({ region, city, suburb: suburb || '' })}
          />
          <div className="chips">
            {[['sale', 'Sale'], ['rent', 'Rent']].map(([v, l]) => (
              <button
                key={v}
                type="button"
                className={`chip ${params.get('listingType') === v ? 'active' : ''}`}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  if (params.get('listingType') === v) next.delete('listingType');
                  else next.set('listingType', v);
                  setParams(next);
                }}
              >
                {l}
              </button>
            ))}
          </div>
          <button className="btn btn-primary btn-sm" type="submit">Apply</button>
        </form>
        <Link to={listHref} className="link-btn">List view</Link>
        <div className="map-pin-list">
          {pins.map((p) => (
            <button
              type="button"
              key={p._id}
              className={`map-pin-card ${active?._id === p._id ? 'active' : ''}`}
              onClick={() => setActive(p)}
            >
              <img src={p.images?.[0] || FALLBACK_IMG} alt="" />
              <div>
                <strong>{p.name}</strong>
                <span className="muted small">{listingTypeLabel(p)} · {formatPrice(p.price, p)}</span>
              </div>
            </button>
          ))}
        </div>
      </aside>
      <div className="map-browse-canvas">
        <div ref={mapEl} className="map-el" />
        {active && (
          <div className="map-popup card">
            <img src={active.images?.[0] || FALLBACK_IMG} alt="" />
            <div>
              <strong>{active.name}</strong>
              <p className="muted small">
                <MapPin size={12} /> {active.location?.suburb || active.location?.city || active.location?.region}
              </p>
              <p>{formatPrice(active.price, active)}</p>
              <Link to={listingPath(active.slug)} className="btn btn-primary btn-sm">View listing</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
