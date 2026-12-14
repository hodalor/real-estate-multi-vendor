import { GHANA_REGIONS, citiesForRegion, isKnownCity, isKnownSuburb, OTHER_CITY, suburbsForCity } from '../lib/ghanaLocations';

const OTHER_SUBURB = '__other_suburb__';

/**
 * Region + city/town + suburb/neighbourhood dropdowns.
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
  const showCustomCity = citySelect === OTHER_CITY;

  const neighbourhoods = suburbsForCity(city);
  const knownSuburb = isKnownSuburb(city, suburb);
  const suburbSelect = !suburb ? '' : knownSuburb ? suburb : OTHER_SUBURB;
  const showCustomSuburb = showSuburb && suburbSelect === OTHER_SUBURB;

  const set = (patch) => onChange({ region, city, suburb, ...patch });

  return (
    <div className="location-fields">
      <label>
        {labels.region || 'Region'}
        <select
          required={required && !allowEmptyRegion}
          value={region}
          onChange={(e) => {
            set({ region: e.target.value, city: '', suburb: '' });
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
            set({ city: v === OTHER_CITY ? '' : v, suburb: '' });
          }}
        >
          <option value="">{labels.cityPlaceholder || (region ? 'Select city / town' : 'Select region first')}</option>
          {cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
          <option value={OTHER_CITY}>Other (type it)</option>
        </select>
      </label>

      {showCustomCity && (
        <label>
          {labels.otherCity || 'Type city / town'}
          <input
            required={required}
            value={city}
            onChange={(e) => set({ city: e.target.value, suburb: '' })}
            placeholder="e.g. New site, village, estate name"
          />
        </label>
      )}

      {showSuburb && (
        <label>
          {labels.suburb || 'Suburb / neighbourhood'}
          <select
            value={suburbSelect}
            disabled={!city}
            onChange={(e) => {
              const v = e.target.value;
              set({ suburb: v === OTHER_SUBURB ? '' : v });
            }}
          >
            <option value="">{city ? 'Select neighbourhood' : 'Select city first'}</option>
            {neighbourhoods.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
            <option value={OTHER_SUBURB}>Other (type it)</option>
          </select>
        </label>
      )}

      {showCustomSuburb && (
        <label>
          Type neighbourhood
          <input
            value={suburb || ''}
            onChange={(e) => set({ suburb: e.target.value })}
            placeholder="Estate, area, landmark"
          />
        </label>
      )}
    </div>
  );
}
