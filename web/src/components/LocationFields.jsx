import { GHANA_REGIONS, citiesForRegion, isKnownCity, OTHER_CITY } from '../lib/ghanaLocations';

/**
 * Region + city/town (+ optional suburb). City is a dropdown of known places
 * with "Other" so users can type a town that is not listed.
 */
export default function LocationFields({
  region = '',
  city = '',
  suburb,
  onChange,
  showSuburb = false,
  allowEmptyRegion = false,
  required = false,
  labels = {},
}) {
  const cities = citiesForRegion(region);
  const known = isKnownCity(region, city);
  const citySelect = !city ? '' : known ? city : OTHER_CITY;
  const showCustom = citySelect === OTHER_CITY;

  const set = (patch) => onChange({ region, city, suburb, ...patch });

  return (
    <div className="form-row location-fields">
      <label>
        {labels.region || 'Region'}
        <select
          required={required && !allowEmptyRegion}
          value={region}
          onChange={(e) => {
            const next = e.target.value;
            set({ region: next, city: '' });
          }}
        >
          {allowEmptyRegion && <option value="">{labels.regionPlaceholder || 'All regions'}</option>}
          {GHANA_REGIONS.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </label>

      <label>
        {labels.city || 'City / town'}
        <select
          required={required}
          value={citySelect}
          disabled={!region && !allowEmptyRegion}
          onChange={(e) => {
            const v = e.target.value;
            set({ city: v === OTHER_CITY ? '' : v });
          }}
        >
          <option value="">{labels.cityPlaceholder || (region ? 'Select city / town' : 'Select region first')}</option>
          {cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
          <option value={OTHER_CITY}>Other (type it)</option>
        </select>
      </label>

      {showCustom && (
        <label>
          {labels.otherCity || 'Type city / town'}
          <input
            required={required}
            value={city}
            onChange={(e) => set({ city: e.target.value })}
            placeholder="e.g. New site, village, estate name"
          />
        </label>
      )}

      {showSuburb && (
        <label>
          {labels.suburb || 'Suburb / neighbourhood'}
          <input
            value={suburb || ''}
            onChange={(e) => set({ suburb: e.target.value })}
            placeholder="Optional"
          />
        </label>
      )}
    </div>
  );
}
