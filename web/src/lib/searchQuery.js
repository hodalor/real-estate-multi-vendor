import { GHANA_CITIES, GHANA_REGIONS, GHANA_SUBURBS } from './ghanaLocations';

const RENT_RE = /\b(for\s+rent|to\s+let|rentals?|renting)\b|\brent\b/i;
const SALE_RE = /\b(for\s+sale|to\s+buy|buying|purchase|buy)\b|\bsale\b/i;
const BED_RE = /\b(\d+)\s*-?\s*(bed(?:room)?s?|br)\b/i;

function strip(re, text) {
  return String(text || '').replace(re, ' ').replace(/\s+/g, ' ').trim();
}

function allPlaces() {
  const cities = [];
  Object.entries(GHANA_CITIES).forEach(([region, list]) => {
    list.forEach((city) => {
      cities.push({ region, city, kind: 'city' });
      (GHANA_SUBURBS[city] || []).forEach((suburb) => {
        cities.push({ region, city, suburb, kind: 'suburb' });
      });
    });
  });
  return cities;
}

export function parseListingSearch(raw) {
  let term = String(raw || '').trim();
  const out = { term: '', listingType: '', region: '', city: '', suburb: '', bedrooms: '' };
  if (!term) return out;

  if (RENT_RE.test(term) && !SALE_RE.test(term)) {
    out.listingType = 'rent';
    term = strip(RENT_RE, term);
  } else if (SALE_RE.test(term) && !RENT_RE.test(term)) {
    out.listingType = 'sale';
    term = strip(SALE_RE, term);
  }

  const bed = term.match(BED_RE);
  if (bed) {
    out.bedrooms = String(Number(bed[1]));
    term = strip(BED_RE, term);
  }

  const lower = term.toLowerCase();
  const regionHit = GHANA_REGIONS.find((r) => lower.includes(r.toLowerCase()));
  if (regionHit) {
    out.region = regionHit;
    term = strip(new RegExp(regionHit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), term);
  }

  const places = allPlaces();
  const suburbHit = places
    .filter((p) => p.kind === 'suburb')
    .sort((a, b) => b.suburb.length - a.suburb.length)
    .find((p) => lower.includes(p.suburb.toLowerCase()));
  if (suburbHit) {
    out.region = out.region || suburbHit.region;
    out.city = suburbHit.city;
    out.suburb = suburbHit.suburb;
    term = strip(new RegExp(suburbHit.suburb.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), term);
  } else {
    const cityHit = places
      .filter((p) => p.kind === 'city')
      .sort((a, b) => b.city.length - a.city.length)
      .find((p) => lower.includes(p.city.toLowerCase()));
    if (cityHit) {
      out.region = out.region || cityHit.region;
      out.city = cityHit.city;
      term = strip(new RegExp(cityHit.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), term);
    }
  }

  out.term = term;
  return out;
}

export function searchToParams(parsed, extra = {}) {
  const next = new URLSearchParams();
  const merged = { ...parsed, ...extra };
  ['listingType', 'region', 'city', 'suburb', 'bedrooms', 'q'].forEach((k) => {
    const v = k === 'q' ? merged.term || merged.q : merged[k];
    if (v) next.set(k, String(v));
  });
  return next;
}
