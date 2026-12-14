import { GHANA_REGIONS, citiesForRegion, isKnownCity, OTHER_CITY } from '../lib/ghanaLocations';

export default function LocationFields({
  region = '',
  city = '',
  suburb,
  onChange,
  showSuburb = false,
  allowEmptyRegion = false,
  required = false,
}) {
  const cities = citiesForRegion(region);
  const known = isKnownCity(region, city);
  const citySelect = !city ? '' : known ? city : OTHER_CITY;
  const showCustom = citySelect === OTHER_CITY;
  const set = (patch) => onChange({ region, city, suburb, ...patch });

  return (
    <div className="form-row">
      <label className="field">
        <span>Region</span>
        <select
          required={required && !allowEmptyRegion}
          value={region}
          onChange={(e) => set({ region: e.target.value, city: '' })}
        >
          {allowEmptyRegion && <option value="">All regions</option>}
          {GHANA_REGIONS.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>City / town</span>
        <select
          required={required}
          value={citySelect}
          onChange={(e) => {
            const v = e.target.value;
            set({ city: v === OTHER_CITY ? '' : v });
          }}
        >
          <option value="">Select city / town</option>
          {cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
          <option value={OTHER_CITY}>Other (type it)</option>
        </select>
      </label>
      {showCustom && (
        <label className="field">
          <span>Type city / town</span>
          <input required={required} value={city} onChange={(e) => set({ city: e.target.value })} placeholder="Town or estate name" />
        </label>
      )}
      {showSuburb && (
        <label className="field">
          <span>Suburb / neighbourhood</span>
          <input value={suburb || ''} onChange={(e) => set({ suburb: e.target.value })} />
        </label>
      )}
    </div>
  );
}
